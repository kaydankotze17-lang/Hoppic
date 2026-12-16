/**
 * @file src/server/billingHelpers.ts
 * @description Worker-safe multi-rail billing helpers requiring zero SDKs:
 * - No-card owner payout rails: PayPal Orders v2 REST API, Paystack (Instant EFT / Bank / Card), Ko-fi Webhooks
 * - Standard card rail: Stripe Checkout Sessions + Webhook HMAC-SHA256 verification
 * - Idempotent fulfillment expanding central platform storage pool + personal quota + HopPic Plus.
 */

import crypto from 'node:crypto';
import {
  computePlusExpirationIso,
  DEFAULT_ACCOUNT_QUOTA_BYTES,
  getStorageContributionPack,
} from '../shared/storage';
import type { StorageContributionRecord } from '../shared/types';
import { getEnvVar, type RuntimeEnv } from './runtimeEnv';
import { addAuditLog, type StoredDatabase } from './storeCore';

export function isStripeConfigured(env?: RuntimeEnv): boolean {
  const secretKey = getEnvVar('STRIPE_SECRET_KEY', env).trim();
  return Boolean(secretKey && (secretKey.startsWith('sk_') || secretKey.startsWith('rk_')));
}

export function isStripeWebhookConfigured(env?: RuntimeEnv): boolean {
  const secret = getEnvVar('STRIPE_WEBHOOK_SECRET', env).trim();
  return Boolean(secret && secret.startsWith('whsec_'));
}

export function isPayPalConfigured(env?: RuntimeEnv): boolean {
  return Boolean(
    getEnvVar('PAYPAL_CLIENT_ID', env).trim() && getEnvVar('PAYPAL_CLIENT_SECRET', env).trim(),
  );
}

export function isPaystackConfigured(env?: RuntimeEnv): boolean {
  const key = getEnvVar('PAYSTACK_SECRET_KEY', env).trim();
  return Boolean(key && (key.startsWith('sk_') || key.length >= 16));
}

export function isKofiConfigured(env?: RuntimeEnv): boolean {
  return Boolean(
    getEnvVar('KOFI_VERIFICATION_TOKEN', env).trim() && getEnvVar('KOFI_PAGE_URL', env).trim(),
  );
}

export function isAnyProductionBillingSecretConfigured(env?: RuntimeEnv): boolean {
  return Boolean(
    isStripeConfigured(env) ||
      isStripeWebhookConfigured(env) ||
      isPayPalConfigured(env) ||
      isPaystackConfigured(env) ||
      isKofiConfigured(env) ||
      getEnvVar('HOPPIC_BILLING_WEBHOOK_SECRET', env).trim(),
  );
}

export function getPayPalApiOrigin(env?: RuntimeEnv): string {
  const rawEnv = getEnvVar('PAYPAL_ENV', env).trim().toLowerCase();
  if (rawEnv === 'sandbox') return 'https://api-m.sandbox.paypal.com';
  return 'https://api-m.paypal.com';
}

export function normalizeKofiPageUrl(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) {
    try {
      const u = new URL(clean);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return `https://${u.host}${u.pathname.replace(/\/+$/, '')}`;
      }
    } catch {
      return '';
    }
    return '';
  }
  const slug = clean.replace(/^@+/, '').replace(/[^a-zA-Z0-9_-]/g, '');
  return slug ? `https://ko-fi.com/${slug}` : '';
}

export function computeStorageContributionHmac(
  payload: string,
  env?: RuntimeEnv,
): string {
  const secret =
    getEnvVar('HOPPIC_BILLING_WEBHOOK_SECRET', env) ||
    getEnvVar('HOPPIC_SESSION_SECRET', env) ||
    'hoppic-preview-billing-key';
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function timingSafeHexEquals(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
  } catch {
    return false;
  }
}

export function timingSafeStringEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

/**
 * Verifies Stripe `Stripe-Signature` header (`t=<timestamp>,v1=<hmac>,...`) over exact raw body.
 * Rejects stale timestamps (>5 min tolerance by default) to prevent replay attacks.
 */
export function verifyStripeWebhookSignature(options: {
  rawBody: string;
  signatureHeader: string;
  webhookSecret: string;
  toleranceSeconds?: number;
  nowSec?: number;
}): { ok: boolean; reason?: string } {
  const { rawBody, signatureHeader, webhookSecret } = options;
  if (!webhookSecret) return { ok: false, reason: 'STRIPE_WEBHOOK_SECRET is not configured.' };
  if (!signatureHeader) return { ok: false, reason: 'Missing Stripe-Signature header.' };

  const parts = signatureHeader.split(',').map((s) => s.trim());
  let timestampStr = '';
  const signatures: string[] = [];
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === 't') timestampStr = val;
    if (key === 'v1' && val) signatures.push(val);
  }

  const timestampSec = Number(timestampStr);
  if (!Number.isFinite(timestampSec) || timestampSec <= 0 || signatures.length === 0) {
    return { ok: false, reason: 'Malformed Stripe-Signature header.' };
  }

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? 300;
  if (Math.abs(nowSec - timestampSec) > tolerance) {
    return { ok: false, reason: 'Stripe webhook timestamp outside allowed 5-minute tolerance window.' };
  }

  const signedPayload = `${timestampStr}.${rawBody}`;
  const expected = crypto.createHmac('sha256', webhookSecret).update(signedPayload).digest('hex');

  const matched = signatures.some((sig) => timingSafeHexEquals(sig, expected));
  if (!matched) {
    return { ok: false, reason: 'Stripe webhook HMAC signature verification failed.' };
  }
  return { ok: true };
}

/**
 * Verifies Paystack `x-paystack-signature` (HMAC-SHA512 hex digest of exact raw body).
 */
export function verifyPaystackWebhookSignature(options: {
  rawBody: string;
  signatureHeader: string;
  secretKey: string;
}): boolean {
  if (!options.secretKey || !options.signatureHeader) return false;
  const expected = crypto
    .createHmac('sha512', options.secretKey)
    .update(options.rawBody)
    .digest('hex');
  return timingSafeHexEquals(options.signatureHeader, expected);
}

/**
 * Calls Stripe REST API directly using Web Standard fetch (compatible with Cloudflare Workers & Node).
 */
export async function createStripeCheckoutSession(options: {
  packName: string;
  packDescription: string;
  amountUsdCents: number;
  contributionId: string;
  sessionId: string;
  idempotencyKey: string;
  userId: string;
  username: string;
  customerEmail?: string;
  successUrl: string;
  cancelUrl: string;
}, env?: RuntimeEnv): Promise<{ ok: true; stripeSessionId: string; checkoutUrl: string } | { ok: false; error: string }> {
  const secretKey = getEnvVar('STRIPE_SECRET_KEY', env).trim();
  if (!secretKey) {
    return { ok: false, error: 'STRIPE_SECRET_KEY is not configured.' };
  }

  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', options.successUrl);
  params.set('cancel_url', options.cancelUrl);
  params.set('client_reference_id', options.userId);
  if (options.customerEmail) {
    params.set('customer_email', options.customerEmail);
  }
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', 'usd');
  params.set('line_items[0][price_data][unit_amount]', String(options.amountUsdCents));
  params.set('line_items[0][price_data][product_data][name]', `HopPic Storage Pool: ${options.packName}`);
  params.set('line_items[0][price_data][product_data][description]', options.packDescription.slice(0, 300));
  params.set('metadata[hoppic_kind]', 'storage_pool_plus');
  params.set('metadata[hoppic_contribution_id]', options.contributionId);
  params.set('metadata[hoppic_session_id]', options.sessionId);
  params.set('metadata[hoppic_idempotency_key]', options.idempotencyKey);
  params.set('metadata[hoppic_user_id]', options.userId);
  params.set('metadata[hoppic_username]', options.username);

  try {
    const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': options.idempotencyKey,
      },
      body: params.toString(),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!resp.ok || !json.id || !json.url) {
      return {
        ok: false,
        error: json.error?.message || `Stripe Checkout creation failed (${resp.status}).`,
      };
    }
    return { ok: true, stripeSessionId: json.id, checkoutUrl: json.url };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Stripe Checkout API.',
    };
  }
}

export async function retrieveStripeCheckoutSession(
  stripeSessionId: string,
  env?: RuntimeEnv,
): Promise<{
  ok: true;
  id: string;
  paymentStatus: string;
  amountTotal: number | null;
  currency: string | null;
  metadata: Record<string, string>;
} | { ok: false; error: string }> {
  const secretKey = getEnvVar('STRIPE_SECRET_KEY', env).trim();
  if (!secretKey) {
    return { ok: false, error: 'STRIPE_SECRET_KEY is not configured.' };
  }
  try {
    const resp = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(stripeSessionId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${secretKey}` },
      },
    );
    const json = (await resp.json().catch(() => ({}))) as {
      id?: string;
      payment_status?: string;
      amount_total?: number | null;
      currency?: string | null;
      metadata?: Record<string, string>;
      error?: { message?: string };
    };
    if (!resp.ok || !json.id) {
      return {
        ok: false,
        error: json.error?.message || `Stripe session lookup failed (${resp.status}).`,
      };
    }
    return {
      ok: true,
      id: json.id,
      paymentStatus: String(json.payment_status || ''),
      amountTotal: typeof json.amount_total === 'number' ? json.amount_total : null,
      currency: json.currency || null,
      metadata: json.metadata || {},
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify session with Stripe.',
    };
  }
}

// ============================================================================
// PAYPAL ORDERS v2 REST API (No credit card required — balance/bank payouts)
// ============================================================================
async function fetchPayPalAccessToken(env?: RuntimeEnv): Promise<{ ok: true; token: string; apiOrigin: string } | { ok: false; error: string }> {
  const clientId = getEnvVar('PAYPAL_CLIENT_ID', env).trim();
  const clientSecret = getEnvVar('PAYPAL_CLIENT_SECRET', env).trim();
  if (!clientId || !clientSecret) {
    return { ok: false, error: 'PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are not configured.' };
  }
  const apiOrigin = getPayPalApiOrigin(env);
  const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
  try {
    const resp = await fetch(`${apiOrigin}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    const json = (await resp.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
    if (!resp.ok || !json.access_token) {
      return {
        ok: false,
        error: json.error_description || `PayPal OAuth token request failed (${resp.status}).`,
      };
    }
    return { ok: true, token: json.access_token, apiOrigin };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach PayPal OAuth API.',
    };
  }
}

export async function createPayPalOrder(options: {
  packName: string;
  amountUsdCents: number;
  contributionId: string;
  idempotencyKey: string;
  returnUrl: string;
  cancelUrl: string;
}, env?: RuntimeEnv): Promise<{ ok: true; orderId: string; approveUrl: string } | { ok: false; error: string }> {
  const auth = await fetchPayPalAccessToken(env);
  if (!auth.ok) return auth;

  const usdValue = (options.amountUsdCents / 100).toFixed(2);
  try {
    const resp = await fetch(`${auth.apiOrigin}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': options.idempotencyKey,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: options.contributionId,
            custom_id: options.contributionId,
            description: `HopPic Storage Pool: ${options.packName}`.slice(0, 120),
            amount: {
              currency_code: 'USD',
              value: usdValue,
            },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              brand_name: 'HopPic',
              landing_page: 'LOGIN',
              user_action: 'PAY_NOW',
              return_url: options.returnUrl,
              cancel_url: options.cancelUrl,
            },
          },
        },
      }),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      id?: string;
      links?: Array<{ rel?: string; href?: string }>;
      message?: string;
    };
    const approveLink =
      json.links?.find((l) => l.rel === 'payer-action')?.href ||
      json.links?.find((l) => l.rel === 'approve')?.href;
    if (!resp.ok || !json.id || !approveLink) {
      return {
        ok: false,
        error: json.message || `PayPal order creation failed (${resp.status}).`,
      };
    }
    return { ok: true, orderId: json.id, approveUrl: approveLink };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create PayPal order.',
    };
  }
}

export async function captureOrVerifyPayPalOrder(
  orderId: string,
  env?: RuntimeEnv,
): Promise<{
  ok: true;
  status: string;
  capturedCents: number | null;
  currency: string | null;
  customId: string | null;
} | { ok: false; error: string }> {
  const auth = await fetchPayPalAccessToken(env);
  if (!auth.ok) return auth;

  try {
    const capResp = await fetch(
      `${auth.apiOrigin}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.token}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );
    let json = (await capResp.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      purchase_units?: Array<{
        custom_id?: string;
        payments?: {
          captures?: Array<{
            status?: string;
            amount?: { value?: string; currency_code?: string };
          }>;
        };
      }>;
    };

    // If order was already captured, inspect order state via GET
    if (!capResp.ok) {
      const getResp = await fetch(
        `${auth.apiOrigin}/v2/checkout/orders/${encodeURIComponent(orderId)}`,
        {
          headers: { Authorization: `Bearer ${auth.token}` },
        },
      );
      if (!getResp.ok) {
        return { ok: false, error: json.message || `PayPal order verification failed (${capResp.status}).` };
      }
      json = (await getResp.json().catch(() => ({}))) as typeof json;
    }

    const capture = json.purchase_units?.[0]?.payments?.captures?.[0];
    const valueNum = Number(capture?.amount?.value);
    const capturedCents = Number.isFinite(valueNum) ? Math.round(valueNum * 100) : null;
    return {
      ok: true,
      status: String(capture?.status || json.status || ''),
      capturedCents,
      currency: capture?.amount?.currency_code || null,
      customId: json.purchase_units?.[0]?.custom_id || null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to capture PayPal order.',
    };
  }
}

// ============================================================================
// PAYSTACK API (Bank EFT / Capitec Pay / Instant EFT -> direct bank payout)
// ============================================================================
export function computePaystackExpectedAmount(
  amountUsdCents: number,
  env?: RuntimeEnv,
): { currency: string; minorAmount: number } {
  const configuredCurrency = (getEnvVar('PAYSTACK_CURRENCY', env) || 'USD').trim().toUpperCase();
  const allowed = ['USD', 'ZAR', 'NGN', 'GHS', 'KES'].includes(configuredCurrency)
    ? configuredCurrency
    : 'USD';
  if (allowed === 'USD') {
    return { currency: 'USD', minorAmount: amountUsdCents };
  }
  const defaultRates: Record<string, number> = {
    ZAR: 18.5,
    NGN: 1550,
    GHS: 15.5,
    KES: 129,
  };
  const parsedRate = Number(getEnvVar('PAYSTACK_USD_RATE', env));
  const rate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : defaultRates[allowed] || 1;
  return {
    currency: allowed,
    minorAmount: Math.max(100, Math.round(amountUsdCents * rate)),
  };
}

export async function initializePaystackCheckout(options: {
  email: string;
  reference: string;
  amountUsdCents: number;
  contributionId: string;
  packId: string;
  userId: string;
  callbackUrl: string;
}, env?: RuntimeEnv): Promise<{
  ok: true;
  authorizationUrl: string;
  reference: string;
  minorAmount: number;
  currency: string;
} | { ok: false; error: string }> {
  const secretKey = getEnvVar('PAYSTACK_SECRET_KEY', env).trim();
  if (!secretKey) {
    return { ok: false, error: 'PAYSTACK_SECRET_KEY is not configured.' };
  }
  const { currency, minorAmount } = computePaystackExpectedAmount(options.amountUsdCents, env);
  try {
    const resp = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: options.email,
        amount: minorAmount,
        currency,
        reference: options.reference,
        callback_url: options.callbackUrl,
        metadata: {
          hoppic_contribution_id: options.contributionId,
          hoppic_pack_id: options.packId,
          hoppic_user_id: options.userId,
        },
      }),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!resp.ok || !json.status || !json.data?.authorization_url) {
      return {
        ok: false,
        error: json.message || `Paystack initialization failed (${resp.status}).`,
      };
    }
    return {
      ok: true,
      authorizationUrl: json.data.authorization_url,
      reference: json.data.reference || options.reference,
      minorAmount,
      currency,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Paystack API.',
    };
  }
}

export async function verifyPaystackTransaction(
  reference: string,
  env?: RuntimeEnv,
): Promise<{
  ok: true;
  status: string;
  amountMinor: number | null;
  currency: string | null;
} | { ok: false; error: string }> {
  const secretKey = getEnvVar('PAYSTACK_SECRET_KEY', env).trim();
  if (!secretKey) {
    return { ok: false, error: 'PAYSTACK_SECRET_KEY is not configured.' };
  }
  try {
    const resp = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
      },
    );
    const json = (await resp.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
      data?: { status?: string; amount?: number; currency?: string };
    };
    if (!resp.ok || !json.status || !json.data) {
      return { ok: false, error: json.message || `Paystack verification failed (${resp.status}).` };
    }
    return {
      ok: true,
      status: String(json.data.status || ''),
      amountMinor: typeof json.data.amount === 'number' ? json.data.amount : null,
      currency: json.data.currency || null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify Paystack transaction.',
    };
  }
}

/**
 * Idempotently fulfills a verified paid Storage Sponsorship + HopPic Plus contribution:
 * 1. Adds pack.platformStorageBytes to central db.config.storageQuotaBytes (the website gets the storage).
 * 2. Adds pack.personalBonusBytes to the contributor's account storageQuotaBytes.
 * 3. Activates / extends HopPic Plus on the contributor's account.
 */
export function fulfillStorageContributionTx(
  db: StoredDatabase,
  tx: StorageContributionRecord,
  nowIso = new Date().toISOString(),
): {
  ok: boolean;
  alreadyFulfilled: boolean;
  error?: string;
} {
  if (tx.status === 'verified_paid') {
    return { ok: true, alreadyFulfilled: true };
  }
  const pack = getStorageContributionPack(tx.packId);
  if (!pack) {
    return { ok: false, alreadyFulfilled: false, error: 'Invalid storage contribution pack.' };
  }
  const owner = db.users.find((u) => u.id === tx.userId);
  if (!owner) {
    return { ok: false, alreadyFulfilled: false, error: 'Contributor account not found.' };
  }

  tx.status = 'verified_paid';
  tx.verifiedAt = nowIso;

  // 1. Expand central platform storage pool so the site receives the purchased storage capacity
  db.config.storageQuotaBytes = Math.max(0, Number(db.config.storageQuotaBytes) || 0) + pack.platformStorageBytes;

  // 2. Boost contributor's personal creator quota above their baseline
  const currentPersonalQuota =
    typeof owner.storageQuotaBytes === 'number' && owner.storageQuotaBytes > 0
      ? owner.storageQuotaBytes
      : DEFAULT_ACCOUNT_QUOTA_BYTES;
  owner.storageQuotaBytes = currentPersonalQuota + pack.personalBonusBytes;

  // 3. Grant or stack HopPic Plus entitlement
  owner.isPlus = true;
  if (owner.plusPlan !== 'plus_annual') {
    owner.plusPlan = pack.plusPlanGranted;
  }
  owner.plusExpiresAt = computePlusExpirationIso(owner.plusExpiresAt, pack.plusDays, Date.parse(nowIso));

  addAuditLog(
    db,
    owner.id,
    owner.username,
    'STORAGE_POOL_PLUS_ACTIVATED',
    'storage_contribution',
    tx.id,
    `Verified payment (${tx.billingMode}) for ${pack.name}: +${pack.platformStorageGb} GB platform pool, +${pack.personalBonusGb} GB creator quota, +${pack.plusDays}d HopPic Plus.`,
  );

  return { ok: true, alreadyFulfilled: false };
}
