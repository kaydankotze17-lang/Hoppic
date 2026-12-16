/**
 * @file src/server/billingHelpers.ts
 * @description Worker-safe Stripe Checkout Sessions, Webhook Signature (HMAC-SHA256 + timingSafeEqual),
 * and idempotent External Storage Sponsorship + HopPic Plus fulfillment helpers.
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

export function isAnyProductionBillingSecretConfigured(env?: RuntimeEnv): boolean {
  return Boolean(
    isStripeConfigured(env) ||
      isStripeWebhookConfigured(env) ||
      getEnvVar('HOPPIC_BILLING_WEBHOOK_SECRET', env).trim(),
  );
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
