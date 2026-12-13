/**
 * @file src/server/runtimeEnv.ts
 * @description Runtime-agnostic environment lookup for both Node.js (`process.env`)
 * and Cloudflare Workers (`env` bindings). Never hardcodes secrets or exposes private keys.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

export interface RuntimeEnv {
  PORT?: string;
  NODE_ENV?: string;
  APP_URL?: string;
  HOPPIC_APP_URL?: string;
  HOPPIC_ENVIRONMENT?: string;
  HOPPIC_FOUNDER_EMAIL?: string;
  HOPPIC_SESSION_SECRET?: string;
  HOPPIC_STORAGE_QUOTA_BYTES?: string;
  HOPPIC_ANDROID_APK_URL?: string;
  HOPPIC_IOS_APP_URL?: string;
  HOPPIC_WINDOWS_APP_URL?: string;
  HOPPIC_MAC_APP_URL?: string;
  HOPPIC_LINUX_APP_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  EMAIL_PROVIDER_API_KEY?: string;
  EMAIL_FROM_ADDRESS?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  GEMINI_API_KEY?: string;
}

const runtimeEnvStorage = new AsyncLocalStorage<RuntimeEnv>();

export function runWithRuntimeEnv<T>(env: RuntimeEnv, fn: () => T): T {
  return runtimeEnvStorage.run(env, fn);
}

export function getActiveRuntimeEnv(): RuntimeEnv {
  return runtimeEnvStorage.getStore() || {};
}

export function getEnvVar(key: keyof RuntimeEnv, explicitEnv?: RuntimeEnv): string {
  const fromExplicit = explicitEnv?.[key];
  if (typeof fromExplicit === 'string' && fromExplicit.length > 0) {
    return fromExplicit;
  }
  const fromStore = runtimeEnvStorage.getStore()?.[key];
  if (typeof fromStore === 'string' && fromStore.length > 0) {
    return fromStore;
  }
  if (typeof process !== 'undefined' && process.env) {
    const fromProcess = process.env[key as string];
    if (typeof fromProcess === 'string' && fromProcess.length > 0) {
      return fromProcess;
    }
  }
  return '';
}

export function isNodeRuntime(): boolean {
  return typeof process !== 'undefined' && process.release?.name === 'node';
}
