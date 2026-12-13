/**
 * @file src/server/oauthHelpers.ts
 * @description Runtime-agnostic Google OAuth 2.0 helpers (APP_URL/Worker origin resolution,
 * isolate-safe stateless HMAC+PKCE state tokens paired with HttpOnly browser cookies,
 * single-use local replay protection, and safe callback HTML).
 */

import crypto from 'node:crypto';
import { getEnvVar, type RuntimeEnv } from './runtimeEnv';
import { getSessionSecret } from './auth';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;

interface PendingStateEntry {
  nonceHash: string;
  codeVerifier: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __hoppicOauthPendingStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalStore.__hoppicOauthPendingStates ??= new Map());

export const OAUTH_STATE_COOKIE_NAME = 'oauth_state_nonce';

export function getAppUrl(requestOrigin?: string, env?: RuntimeEnv): string {
  const candidates = [getEnvVar('APP_URL', env), getEnvVar('HOPPIC_APP_URL', env)];
  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'MY_APP_URL' || trimmed.startsWith('REPLACE_')) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return trimmed.replace(/\/+$/, '');
      }
    } catch {
      // ignore invalid configured URL
    }
  }
  if (requestOrigin) {
    return requestOrigin.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getExpectedOrigin(requestOrigin?: string, env?: RuntimeEnv): string {
  return new URL(getAppUrl(requestOrigin, env)).origin;
}

export function isHttpsRuntime(
  forwardedProto?: string | string[] | null,
  isSecure?: boolean,
  requestOrigin?: string,
  env?: RuntimeEnv,
): boolean {
  if (isSecure) return true;
  if (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  if (requestOrigin?.startsWith('https://')) return true;
  return getAppUrl(requestOrigin, env).startsWith('https://');
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined | null,
  requestOrigin?: string,
  env?: RuntimeEnv,
): boolean {
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin(requestOrigin, env)) return true;
  if (requestOrigin && originHeader === requestOrigin) return true;
  return false;
}

export function getRedirectUri(
  callbackPath = '/auth/callback',
  requestOrigin?: string,
  env?: RuntimeEnv,
): string {
  return `${getAppUrl(requestOrigin, env)}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function base64UrlEncode(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function createOAuthState(): { state: string; nonce: string; codeChallenge: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = base64UrlEncode(crypto.randomBytes(32));
  const codeChallenge = base64UrlEncode(crypto.createHash('sha256').update(codeVerifier).digest());

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce, codeChallenge };
}

/**
 * Stateless cross-isolate signed OAuth state bundle for Cloudflare Workers:
 * binds the `state` parameter, PKCE `codeVerifier`, and expiration inside an
 * HMAC-SHA256 signed HttpOnly cookie (`OAUTH_STATE_COOKIE_NAME`).
 */
export function createSignedOAuthStateCookie(env?: RuntimeEnv): {
  state: string;
  cookieToken: string;
  codeChallenge: string;
} {
  const state = crypto.randomBytes(32).toString('hex');
  const codeVerifier = base64UrlEncode(crypto.randomBytes(32));
  const codeChallenge = base64UrlEncode(crypto.createHash('sha256').update(codeVerifier).digest());
  const payload = {
    stateHash: sha256Hex(state),
    codeVerifier,
    exp: Date.now() + STATE_TTL_MS,
  };
  const payloadB64 = base64UrlEncode(Buffer.from(JSON.stringify(payload), 'utf8'));
  const sig = crypto
    .createHmac('sha256', getSessionSecret(env))
    .update(payloadB64)
    .digest('hex');

  return {
    state,
    cookieToken: `v2.${payloadB64}.${sig}`,
    codeChallenge,
  };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  env?: RuntimeEnv,
): { ok: true; codeVerifier: string } | { ok: false } {
  if (!incomingState || !cookieNonce) return { ok: false };

  // Support stateless v2 signed cookie tokens across Cloudflare Worker isolates
  if (cookieNonce.startsWith('v2.')) {
    const parts = cookieNonce.split('.');
    if (parts.length !== 3) return { ok: false };
    const [, payloadB64, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret(env))
      .update(payloadB64)
      .digest('hex');
    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false };
    }
    try {
      const decoded = JSON.parse(base64UrlDecode(payloadB64)) as {
        stateHash?: string;
        codeVerifier?: string;
        exp?: number;
      };
      if (
        !decoded.stateHash ||
        !decoded.codeVerifier ||
        typeof decoded.exp !== 'number' ||
        decoded.exp <= Date.now()
      ) {
        return { ok: false };
      }
      const expectedStateBuf = Buffer.from(decoded.stateHash, 'utf8');
      const actualStateBuf = Buffer.from(sha256Hex(incomingState), 'utf8');
      if (
        expectedStateBuf.length !== actualStateBuf.length ||
        !crypto.timingSafeEqual(expectedStateBuf, actualStateBuf)
      ) {
        return { ok: false };
      }
      return { ok: true, codeVerifier: decoded.codeVerifier };
    } catch {
      return { ok: false };
    }
  }

  // Fallback in-memory single-use validation for direct createOAuthState() callers
  const entry = pendingStates.get(incomingState);
  if (!entry) return { ok: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { ok: false };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  const match =
    expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!match) return { ok: false };
  return { ok: true, codeVerifier: entry.codeVerifier };
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Google sign-in failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Google sign-in successful. This window will close automatically.'
    : 'Google sign-in failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>HopPic Google Sign-In</title></head>
  <body>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
