import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createSignedOAuthStateCookie,
  OAUTH_STATE_COOKIE_NAME,
  peekOAuthStateClient,
  renderOAuthCallbackHtml,
} from './oauthHelpers';
import { syncScrapeCountsFromVideos } from './scraperCore';
import { createCleanInitialDatabase } from './storeCore';
import { handleWebApiRequest, type WebApiPlatformAdapter } from './webApi';

const TEST_ENV = {
  HOPPIC_ENVIRONMENT: 'production',
  APP_URL: 'https://hoppic.example.workers.dev',
  HOPPIC_SESSION_SECRET: 'test_android_oauth_secret_0123456789abcdef',
  GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
};

function makeAdapter(env: Record<string, string>): WebApiPlatformAdapter {
  let db = createCleanInitialDatabase(0, env);
  return {
    runtime: 'worker',
    env,
    loadDb: async () => db,
    saveDb: async (next) => {
      db = next;
    },
    getScrapeStatus: async (currentDb) => ({ ...syncScrapeCountsFromVideos(currentDb) }),
    runScrapeBatch: async (currentDb) => ({ ...syncScrapeCountsFromVideos(currentDb) }),
  };
}

test('Signed OAuth state preserves android client mode and verifies peek helper safely', () => {
  const androidIssued = createSignedOAuthStateCookie(TEST_ENV, 'android');
  assert.equal(peekOAuthStateClient(androidIssued.cookieToken, TEST_ENV), 'android');
  const consumed = consumeOAuthState(androidIssued.state, androidIssued.cookieToken, TEST_ENV);
  assert.equal(consumed.ok, true);
  if (consumed.ok) {
    assert.equal(consumed.client, 'android');
    assert.ok(consumed.codeVerifier.length >= 32);
  }

  const webIssued = createSignedOAuthStateCookie(TEST_ENV);
  assert.equal(peekOAuthStateClient(webIssued.cookieToken, TEST_ENV), 'web');
  assert.equal(peekOAuthStateClient(androidIssued.cookieToken.slice(0, -4) + 'dead', TEST_ENV), 'web');
});

test('renderOAuthCallbackHtml renders hoppic://open deep link for Android and keeps web redirect separate', () => {
  const successHtml = renderOAuthCallbackHtml(true, undefined, 'sid_abc.sig123', {
    isAndroidApp: true,
  });
  assert.ok(successHtml.includes('hoppic://open?auth_token=sid_abc.sig123'));
  assert.ok(successHtml.includes('Open HopPic App'));
  assert.ok(!successHtml.includes("window.location.replace('/')"));

  const errorHtml = renderOAuthCallbackHtml(false, 'Access denied <test>', undefined, {
    isAndroidApp: true,
  });
  assert.ok(errorHtml.includes('hoppic://open?auth_error=Access%20denied%20%3Ctest%3E'));
  assert.ok(errorHtml.includes('&lt;test&gt;'));
  assert.ok(!errorHtml.includes('<test>'));

  const webHtml = renderOAuthCallbackHtml(true, undefined, 'sid_web.sig456');
  assert.ok(webHtml.includes("window.location.replace('/')"));
  assert.ok(!webHtml.includes('hoppic://open'));
});

test('GET /auth/google/start?client=android redirects to Google with SameSite=Lax state cookie', async () => {
  const adapter = makeAdapter(TEST_ENV);
  const req = new Request('https://hoppic.example.workers.dev/auth/google/start?client=android', {
    method: 'GET',
  });
  const res = await handleWebApiRequest(req, adapter);
  assert.equal(res.status, 302);
  const location = res.headers.get('location') || '';
  assert.ok(location.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
  const redirectUrl = new URL(location);
  assert.equal(redirectUrl.searchParams.get('redirect_uri'), 'https://hoppic.example.workers.dev/auth/callback');
  assert.equal(redirectUrl.searchParams.get('code_challenge_method'), 'S256');
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes(`${OAUTH_STATE_COOKIE_NAME}=v2.`));
  assert.ok(setCookie.includes('HttpOnly'));
  assert.ok(setCookie.includes('Secure'));
  assert.ok(/SameSite=Lax/i.test(setCookie));

  const stateParam = redirectUrl.searchParams.get('state') || '';
  const cookieVal = setCookie.split(';')[0].split('=').slice(1).join('=');
  const check = consumeOAuthState(stateParam, decodeURIComponent(cookieVal), TEST_ENV);
  assert.equal(check.ok, true);
  if (check.ok) {
    assert.equal(check.client, 'android');
  }
});

test('GET /api/auth/google/url?client=android returns startUrl without setting mismatched WebView cookie', async () => {
  const adapter = makeAdapter(TEST_ENV);
  const req = new Request('https://hoppic.example.workers.dev/api/auth/google/url?client=android');
  const res = await handleWebApiRequest(req, adapter);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { url: string; startUrl: string };
  assert.equal(body.startUrl, 'https://hoppic.example.workers.dev/auth/google/start?client=android');
  assert.equal(body.url, body.startUrl);
  assert.equal(res.headers.get('set-cookie'), null);
});
