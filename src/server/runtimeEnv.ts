/**
 * @file src/server/runtimeEnv.ts
 * @description Runtime-agnostic environment lookup for both Node.js (`process.env`)
 * and Cloudflare Workers (`env` bindings). Normalizes quotes/whitespace, rejects
 * placeholder templates, and resolves standard variable aliases safely.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

export interface RuntimeEnv {
  PORT?: string;
  NODE_ENV?: string;
  APP_URL?: string;
  HOPPIC_APP_URL?: string;
  HOPPIC_PUBLIC_URL?: string;
  HOPPIC_ENVIRONMENT?: string;
  HOPPIC_FOUNDER_EMAIL?: string;
  HOPPIC_SESSION_SECRET?: string;
  SESSION_SECRET?: string;
  HOPPIC_STORAGE_QUOTA_BYTES?: string;
  HOPPIC_ANDROID_APK_URL?: string;
  HOPPIC_IOS_APP_URL?: string;
  HOPPIC_WINDOWS_APP_URL?: string;
  HOPPIC_MAC_APP_URL?: string;
  HOPPIC_LINUX_APP_URL?: string;
  HOPPIC_BILLING_WEBHOOK_SECRET?: string;
  HOPPIC_CHECKOUT_PROVIDER_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  OAUTH_GOOGLE_CLIENT_ID?: string;
  OAUTH_GOOGLE_CLIENT_SECRET?: string;
  VITE_GOOGLE_CLIENT_ID?: string;
  GOOGLE_SITE_VERIFICATION?: string;
  BING_SITE_VERIFICATION?: string;
  GMAIL_USER?: string;
  GMAIL_EMAIL?: string;
  GMAIL_APP_PASSWORD?: string;
  GMAIL_PASS?: string;
  GMAIL_PASSWORD?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_USERNAME?: string;
  SMTP_PASS?: string;
  SMTP_PASSWORD?: string;
  SMTP_FROM_NAME?: string;
  EMAIL_PROVIDER_API_KEY?: string;
  EMAIL_API_KEY?: string;
  RESEND_API_KEY?: string;
  SENDGRID_API_KEY?: string;
  BREVO_API_KEY?: string;
  POSTMARK_API_KEY?: string;
  EMAIL_FROM_ADDRESS?: string;
  RESEND_FROM_ADDRESS?: string;
  EMAIL_FROM?: string;
  FROM_EMAIL?: string;
  MAIL_FROM?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_PROJECT_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_SERVICE_KEY?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_STORAGE_BUCKET?: string;
  CLOUDINARY_URL?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  VITE_CLOUDINARY_CLOUD_NAME?: string;
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  VITE_CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PUBLISHABLE_KEY?: string;
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_WEBHOOK_ID?: string;
  PAYPAL_ENV?: string;
  PAYSTACK_SECRET_KEY?: string;
  PAYSTACK_PUBLIC_KEY?: string;
  PAYSTACK_CURRENCY?: string;
  PAYSTACK_USD_RATE?: string;
  KOFI_VERIFICATION_TOKEN?: string;
  KOFI_PAGE_URL?: string;
  BUNNY_STORAGE_ZONE?: string;
  BUNNY_STORAGE_API_KEY?: string;
  BUNNY_STORAGE_PASSWORD?: string;
  BUNNY_PULL_ZONE_URL?: string;
  BUNNY_CDN_URL?: string;
  BUNNY_PULL_ZONE?: string;
  BUNNY_STORAGE_ENDPOINT?: string;
  GIPHY_API_KEY?: string;
  KLIPY_API_KEY?: string;
  GEMINI_API_KEY?: string;
}

const runtimeEnvStorage = new AsyncLocalStorage<RuntimeEnv>();

export function runWithRuntimeEnv<T>(env: RuntimeEnv, fn: () => T): T {
  return runtimeEnvStorage.run(env, fn);
}

export function getActiveRuntimeEnv(): RuntimeEnv {
  return runtimeEnvStorage.getStore() || {};
}

export function cleanEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let val = raw.trim();
  if (
    val.length >= 2 &&
    ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
  ) {
    val = val.slice(1, -1).trim();
  }
  val = val.replace(/\\n$/g, '').trim();
  if (!val) return '';
  const upper = val.toUpperCase();
  if (
    upper.startsWith('SET_') ||
    upper.startsWith('REPLACE_') ||
    upper.startsWith('YOUR_') ||
    upper === 'MY_APP_URL' ||
    upper === 'UNDEFINED' ||
    upper === 'NULL'
  ) {
    return '';
  }
  const lower = val.toLowerCase();
  if (lower.includes('your-domain.com') || lower.includes('your-verified-domain.com')) {
    return '';
  }
  return val;
}

export function getEnvVarByName(name: string, explicitEnv?: RuntimeEnv): string {
  const fromExplicit = cleanEnvValue((explicitEnv as Record<string, unknown> | undefined)?.[name]);
  if (fromExplicit) return fromExplicit;

  const fromStore = cleanEnvValue(
    (runtimeEnvStorage.getStore() as Record<string, unknown> | undefined)?.[name],
  );
  if (fromStore) return fromStore;

  if (typeof process !== 'undefined' && process.env) {
    const fromProcess = cleanEnvValue(process.env[name]);
    if (fromProcess) return fromProcess;
  }
  return '';
}

export function getEnvVarAny(names: string[], explicitEnv?: RuntimeEnv): string {
  for (const name of names) {
    const value = getEnvVarByName(name, explicitEnv);
    if (value) return value;
  }
  return '';
}

const KEY_ALIASES: Partial<Record<keyof RuntimeEnv, string[]>> = {
  GOOGLE_CLIENT_ID: [
    'GOOGLE_CLIENT_ID',
    'GOOGLE_OAUTH_CLIENT_ID',
    'OAUTH_GOOGLE_CLIENT_ID',
    'VITE_GOOGLE_CLIENT_ID',
  ],
  GOOGLE_CLIENT_SECRET: [
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_OAUTH_CLIENT_SECRET',
    'OAUTH_GOOGLE_CLIENT_SECRET',
  ],
  GMAIL_USER: [
    'GMAIL_USER',
    'GMAIL_EMAIL',
    'GMAIL_ADDRESS',
    'GOOGLE_EMAIL',
    'EMAIL_USER',
    'MAIL_USER',
    'SMTP_USER',
    'SMTP_USERNAME',
  ],
  GMAIL_APP_PASSWORD: [
    'GMAIL_APP_PASSWORD',
    'GMAIL_PASS',
    'GMAIL_PASSWORD',
    'GOOGLE_APP_PASSWORD',
    'APP_PASSWORD',
    'EMAIL_APP_PASSWORD',
    'MAIL_PASS',
    'MAIL_PASSWORD',
    'SMTP_PASS',
    'SMTP_PASSWORD',
  ],
  EMAIL_PROVIDER_API_KEY: [
    'EMAIL_PROVIDER_API_KEY',
    'RESEND_API_KEY',
    'SENDGRID_API_KEY',
    'BREVO_API_KEY',
    'POSTMARK_API_KEY',
    'EMAIL_API_KEY',
  ],
  EMAIL_FROM_ADDRESS: [
    'EMAIL_FROM_ADDRESS',
    'RESEND_FROM_ADDRESS',
    'EMAIL_FROM',
    'FROM_EMAIL',
    'MAIL_FROM',
  ],
  HOPPIC_SESSION_SECRET: ['HOPPIC_SESSION_SECRET', 'SESSION_SECRET'],
  VITE_SUPABASE_URL: [
    'VITE_SUPABASE_URL',
    'SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
    'SUPABASE_PROJECT_URL',
  ],
  VITE_SUPABASE_ANON_KEY: [
    'VITE_SUPABASE_ANON_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_KEY',
  ],
  SUPABASE_SERVICE_ROLE_KEY: [
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_SERVICE_KEY',
    'SUPABASE_SECRET_KEY',
  ],
  CLOUDINARY_CLOUD_NAME: [
    'CLOUDINARY_CLOUD_NAME',
    'VITE_CLOUDINARY_CLOUD_NAME',
    'NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME',
  ],
  CLOUDINARY_API_KEY: ['CLOUDINARY_API_KEY', 'VITE_CLOUDINARY_API_KEY'],
  BUNNY_STORAGE_API_KEY: ['BUNNY_STORAGE_API_KEY', 'BUNNY_STORAGE_PASSWORD'],
  BUNNY_PULL_ZONE_URL: ['BUNNY_PULL_ZONE_URL', 'BUNNY_CDN_URL', 'BUNNY_PULL_ZONE'],
};

export function getEnvVar(key: keyof RuntimeEnv, explicitEnv?: RuntimeEnv): string {
  const aliases = KEY_ALIASES[key];
  if (aliases) {
    return getEnvVarAny(aliases, explicitEnv);
  }
  return getEnvVarByName(key as string, explicitEnv);
}

export function isCloudflareWorkersRuntime(): boolean {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return ua === 'Cloudflare-Workers' || 'WebSocketPair' in globalThis;
}

export function isNodeRuntime(): boolean {
  if (isCloudflareWorkersRuntime()) return false;
  return typeof process !== 'undefined' && process.release?.name === 'node';
}
