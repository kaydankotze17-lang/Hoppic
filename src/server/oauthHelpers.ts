/**
 * @file src/server/oauthHelpers.ts
 * @description Runtime-agnostic Google OAuth 2.0 helpers (request-origin-first URL resolution,
 * isolate-safe stateless HMAC+PKCE state tokens paired with HttpOnly browser cookies,
 * single-use local replay protection, and BroadcastChannel + opener fallback callback HTML).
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

function parseValidHttpOrigin(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function isLoopbackOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
  } catch {
    return false;
  }
}

export function getConfiguredAppOrigin(env?: RuntimeEnv): string {
  const candidates = [getEnvVar('APP_URL', env), getEnvVar('HOPPIC_APP_URL', env)];
  for (const raw of candidates) {
    const valid = parseValidHttpOrigin(raw);
    if (valid) return valid;
  }
  return '';
}

export function getAppUrl(requestOrigin?: string, env?: RuntimeEnv): string {
  const reqOrigin = parseValidHttpOrigin(requestOrigin);
  const configured = getConfiguredAppOrigin(env);

  // Prefer the active request origin whenever it is a real public origin (e.g., *.workers.dev,
  // custom domain, or *.run.app preview), or when APP_URL is unset, so OAuth redirect_uri,
  // session cookies, and postMessage origins always match the user's current tab.
  if (reqOrigin && (!isLoopbackOrigin(reqOrigin) || !configured)) {
    return reqOrigin;
  }
  if (configured) {
    return configured;
  }
  if (reqOrigin) {
    return reqOrigin;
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
  const reqOrigin = parseValidHttpOrigin(requestOrigin);
  if (reqOrigin && originHeader === reqOrigin) return true;
  const configured = getConfiguredAppOrigin(env);
  if (configured && originHeader === configured) return true;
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

export type OAuthClientMode = 'web' | 'android';

/**
 * Stateless cross-isolate signed OAuth state bundle for Cloudflare Workers:
 * binds the `state` parameter, PKCE `codeVerifier`, client mode, and expiration inside an
 * HMAC-SHA256 signed HttpOnly cookie (`OAUTH_STATE_COOKIE_NAME`).
 */
export function createSignedOAuthStateCookie(
  env?: RuntimeEnv,
  clientMode: OAuthClientMode = 'web',
): {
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
    client: clientMode === 'android' ? 'android' : 'web',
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

/**
 * Non-destructive HMAC-verified read of the `client` hint stored inside the signed v2 cookie.
 * Used only on OAuth error/cancel paths so Android Chrome Custom Tab returns to the app.
 */
export function peekOAuthStateClient(
  cookieNonce: string | undefined,
  env?: RuntimeEnv,
): OAuthClientMode {
  if (!cookieNonce || !cookieNonce.startsWith('v2.')) return 'web';
  const parts = cookieNonce.split('.');
  if (parts.length !== 3) return 'web';
  const [, payloadB64, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret(env))
    .update(payloadB64)
    .digest('hex');
  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return 'web';
  try {
    const decoded = JSON.parse(base64UrlDecode(payloadB64)) as { client?: string };
    return decoded.client === 'android' ? 'android' : 'web';
  } catch {
    return 'web';
  }
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  env?: RuntimeEnv,
): { ok: true; codeVerifier: string; client: OAuthClientMode } | { ok: false } {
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
        client?: string;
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
      return {
        ok: true,
        codeVerifier: decoded.codeVerifier,
        client: decoded.client === 'android' ? 'android' : 'web',
      };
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
  return { ok: true, codeVerifier: entry.codeVerifier, client: 'web' };
}

export interface RenderOAuthCallbackOptions {
  isAndroidApp?: boolean;
}

function buildSafeAndroidDeepLink(
  success: boolean,
  errorMessage?: string,
  sessionToken?: string,
): string | null {
  if (success) {
    if (!sessionToken || !/^[A-Za-z0-9._-]+$/.test(sessionToken)) return null;
    return `hoppic://open?auth_token=${encodeURIComponent(sessionToken)}`;
  }
  const msg = (errorMessage || 'Google sign-in failed. Please try again.').slice(0, 200);
  return `hoppic://open?auth_error=${encodeURIComponent(msg)}`;
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  sessionToken?: string,
  options?: RenderOAuthCallbackOptions,
): string {
  const isAndroidApp = Boolean(options?.isAndroidApp);
  const safeErrorDisplay = (errorMessage || 'Google sign-in failed. You can close this window and try again.')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  if (isAndroidApp) {
    const deepLink = buildSafeAndroidDeepLink(success, errorMessage, sessionToken) || 'hoppic://open';
    const safeHref = deepLink.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const safeLinkJson = JSON.stringify(deepLink).replace(/</g, '\\u003c');
    const statusText = success
      ? 'Signed in with Google. Returning to the HopPic app...'
      : safeErrorDisplay;
    const subText = success
      ? 'If the app does not reopen automatically, tap the button below.'
      : 'Tap below to return to HopPic and try again.';

    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Returning to HopPic</title>
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;background:#121315;color:#F5F6F7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div style="max-width:340px;width:100%;background:#18191C;border:1px solid #2A2D33;border-radius:16px;padding:28px 22px;">
      <p style="font-size:16px;font-weight:600;margin:0 0 8px;">${statusText}</p>
      <p style="font-size:13px;color:#9EA3AE;margin:0 0 20px;line-height:1.45;">${subText}</p>
      <a href="${safeHref}" style="display:inline-block;background:#F5F6F7;color:#121315;font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:10px;">Open HopPic App</a>
    </div>
    <script>
      (function () {
        var target = ${safeLinkJson};
        setTimeout(function () {
          try { window.location.href = target; } catch (e) {}
        }, ${success ? 80 : 350});
      })();
    </script>
  </body>
</html>`;
  }

  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', ...(sessionToken ? { sessionToken } : {}) }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Google sign-in failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Google sign-in successful. Returning you to HopPic...'
    : safeErrorDisplay;

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>HopPic Google Sign-In</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;background:#121315;color:#F5F6F7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div>
      <p style="font-size:15px;margin:0 0 14px;">${statusText}</p>
      <a href="/" style="color:#F5F6F7;font-size:13px;text-decoration:underline;">Return to HopPic</a>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        try {
          if (msg.sessionToken && typeof localStorage !== 'undefined') {
            localStorage.setItem('hoppic_session_token', msg.sessionToken);
          }
        } catch (e) {}
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var bc = new BroadcastChannel('hoppic_oauth_channel');
            bc.postMessage(msg);
            bc.close();
          }
        } catch (e) {}
        if (window.opener) {
          try {
            window.opener.postMessage(msg, window.location.origin);
          } catch (e) {}
          setTimeout(function () { window.close(); }, 120);
        } else {
          setTimeout(function () { window.location.replace('/'); }, ${success ? 120 : 1800});
        }
      })();
    </script>
  </body>
</html>`;
}
