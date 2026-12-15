/**
 * @file src/server/auth.ts
 * @description Runtime-agnostic authentication utilities: password hashing, signed
 * HTTP-only session cookies, TOTP 2FA verification, and bounded request rate limiting.
 * Works identically in Cloudflare Workers (`nodejs_compat`) and Node.js.
 */

import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { isHttpsRuntime } from './oauthHelpers';
import { getEnvVar, type RuntimeEnv } from './runtimeEnv';

export const SESSION_COOKIE_NAME = 'hoppic_sid';

const derivedSecretCache = new Map<string, string>();

export function getSessionSecret(env?: RuntimeEnv): string {
  const configured = getEnvVar('HOPPIC_SESSION_SECRET', env).trim();
  if (configured && !configured.startsWith('REPLACE_WITH_')) {
    return configured;
  }

  // Deterministically derive a stable signing key from long-lived environment configuration
  // so Cloudflare Worker isolate switches or Node restarts never invalidate active sessions.
  const seedMaterial = [
    getEnvVar('SUPABASE_SERVICE_ROLE_KEY', env),
    getEnvVar('SUPABASE_URL', env),
    getEnvVar('GOOGLE_CLIENT_SECRET', env),
    getEnvVar('CLOUDINARY_API_SECRET', env),
    getEnvVar('EMAIL_PROVIDER_API_KEY', env),
    getEnvVar('HOPPIC_FOUNDER_EMAIL', env),
    getEnvVar('APP_URL', env),
    getEnvVar('HOPPIC_ENVIRONMENT', env) || 'development',
  ].join('|');

  const cached = derivedSecretCache.get(seedMaterial);
  if (cached) return cached;

  const derived = crypto
    .createHmac('sha256', 'hoppic-persistent-session-key-v1')
    .update(seedMaterial)
    .digest('hex');
  if (derivedSecretCache.size > 16) {
    derivedSecretCache.clear();
  }
  derivedSecretCache.set(seedMaterial, derived);
  return derived;
}

export function extractBearerToken(authHeader: string | null | undefined): string | undefined {
  if (!authHeader) return undefined;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return undefined;
  const token = trimmed.slice(7).trim();
  return token || undefined;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  if (typeof crypto.scryptSync === 'function') {
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }
  const derived = crypto.pbkdf2Sync(password, salt, 120_000, 64, 'sha256').toString('hex');
  return `pbkdf2:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, originalHex] = parts;
    const derivedBuf = crypto.pbkdf2Sync(password, salt, 120_000, 64, 'sha256');
    const originalBuf = Buffer.from(originalHex, 'hex');
    if (derivedBuf.length !== originalBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, originalBuf);
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (typeof crypto.scryptSync !== 'function') return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export function signSessionId(sessionId: string, env?: RuntimeEnv): string {
  const sig = crypto
    .createHmac('sha256', getSessionSecret(env))
    .update(sessionId)
    .digest('hex');
  return `${sessionId}.${sig}`;
}

export function verifySignedSessionCookie(
  cookieValue: string | undefined,
  env?: RuntimeEnv,
): string | null {
  if (!cookieValue) return null;
  const dotIdx = cookieValue.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = cookieValue.slice(0, dotIdx);
  const providedSig = cookieValue.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret(env))
    .update(sessionId)
    .digest('hex');
  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? sessionId : null;
}

export function parseCookieHeader(header: string | null | undefined): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > -1) {
      try {
        const k = decodeURIComponent(part.slice(0, eq).trim());
        const v = decodeURIComponent(part.slice(eq + 1).trim());
        result[k] = v;
      } catch {
        // ignore malformed cookie encoding
      }
    }
  }
  return result;
}

export function serializeCookie(
  name: string,
  value: string,
  options: {
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: 'lax' | 'strict' | 'none';
    path?: string;
    maxAgeSeconds?: number;
  },
): string {
  const parts = [`${encodeURIComponent(name)}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || '/'}`);
  if (typeof options.maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  const sameSite =
    options.sameSite === 'none' ? 'None' : options.sameSite === 'strict' ? 'Strict' : 'Lax';
  parts.push(`SameSite=${sameSite}`);
  return parts.join('; ');
}

export function parseCookies(req: Request): Record<string, string> {
  return parseCookieHeader(req.headers.cookie);
}

export function getSessionCookieOptions(req?: Request) {
  const isHttps = isHttpsRuntime(req?.headers['x-forwarded-proto'], req?.secure);
  return {
    httpOnly: true,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    secure: isHttps,
    path: '/',
  };
}

export function setSessionCookie(res: Response, sessionId: string, req?: Request): void {
  const signed = signSessionId(sessionId);
  res.cookie(SESSION_COOKIE_NAME, signed, {
    ...getSessionCookieOptions(req),
    maxAge: 365 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response, req?: Request): void {
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
}

// ============================================================================
// RFC-6238 TOTP (2FA) IMPLEMENTATION
// ============================================================================
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const cleaned = base32.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function computeTotpCode(secretBase32: string, stepOffset = 0): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secretBase32: string, code: string): boolean {
  const normalized = code.trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  for (const offset of [-1, 0, 1]) {
    if (computeTotpCode(secretBase32, offset) === normalized) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// BOUNDED SLIDING-WINDOW RATE LIMITER
// ============================================================================
const rateBuckets = new Map<string, number[]>();
const MAX_RATE_BUCKETS = 4000;

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > MAX_RATE_BUCKETS) {
    for (const [bucketKey, tsList] of rateBuckets.entries()) {
      const fresh = tsList.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        rateBuckets.delete(bucketKey);
      } else {
        rateBuckets.set(bucketKey, fresh);
      }
      if (rateBuckets.size <= MAX_RATE_BUCKETS / 2) break;
    }
  }
  const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return true;
}
