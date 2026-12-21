/**
 * @file src/shared/seoHelpers.test.ts
 * @description Unit tests verifying Google/Bing verification token parsing,
 * raw HTML meta tag injection, dynamic robots.txt, and sitemap.xml output
 * shared by the Cloudflare Worker and Express server.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRobotsTxt,
  buildSitemapXml,
  extractVerificationToken,
  injectSeoIntoHtml,
  resolveSeoBaseUrl,
} from '../server/seoHelpers';

test('extractVerificationToken parses full meta tags, smart quotes, DNS TXT, and raw tokens', () => {
  assert.equal(
    extractVerificationToken('<meta name="google-site-verification" content="abc123_XYZ-99" />'),
    'abc123_XYZ-99',
  );
  assert.equal(
    extractVerificationToken("<meta name='google-site-verification' content='single_quoted_42'>"),
    'single_quoted_42',
  );
  assert.equal(
    extractVerificationToken('<meta name="google-site-verification" content=“smart_quote_77” />'),
    'smart_quote_77',
  );
  assert.equal(
    extractVerificationToken('<meta name=google-site-verification content=unquoted_tok_88>'),
    'unquoted_tok_88',
  );
  assert.equal(
    extractVerificationToken('google-site-verification=dns_style_55'),
    'dns_style_55',
  );
  assert.equal(extractVerificationToken('plainToken.123-abc'), 'plainToken.123-abc');
  assert.equal(extractVerificationToken('   '), null);
  assert.equal(extractVerificationToken(null), null);
});

test('injectSeoIntoHtml injects canonical, og:url, and verification tags directly into raw HTML head', () => {
  const raw = '<!doctype html><html><head><title>HopPic</title></head><body></body></html>';
  const out = injectSeoIntoHtml(raw, {
    baseUrl: 'https://hoppic.kaydankotze17.workers.dev/',
    googleSiteVerification: '<meta name="google-site-verification" content="GSC_TEST_TOKEN_123" />',
    bingSiteVerification: 'BING_TEST_456',
  });
  assert.match(out, /<link rel="canonical" href="https:\/\/hoppic\.kaydankotze17\.workers\.dev\/" \/>/);
  assert.match(out, /<meta property="og:url" content="https:\/\/hoppic\.kaydankotze17\.workers\.dev\/" \/>/);
  assert.match(out, /<meta name="google-site-verification" content="GSC_TEST_TOKEN_123" \/>/);
  assert.match(out, /<meta name="msvalidate\.01" content="BING_TEST_456" \/>/);

  // Re-injecting replaces old tags rather than duplicating them
  const out2 = injectSeoIntoHtml(out, {
    baseUrl: 'https://hoppic.kaydankotze17.workers.dev',
    googleSiteVerification: 'UPDATED_TOKEN_999',
  });
  const matches = out2.match(/name="google-site-verification"/g) || [];
  assert.equal(matches.length, 1);
  assert.match(out2, /content="UPDATED_TOKEN_999"/);
  assert.doesNotMatch(out2, /GSC_TEST_TOKEN_123/);
});

test('buildRobotsTxt and buildSitemapXml use workers.dev base URL cleanly', () => {
  const base = resolveSeoBaseUrl('https://hoppic.kaydankotze17.workers.dev/', null);
  assert.equal(base, 'https://hoppic.kaydankotze17.workers.dev');

  const robots = buildRobotsTxt(base);
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Sitemap: https:\/\/hoppic\.kaydankotze17\.workers\.dev\/sitemap\.xml/);

  const xml = buildSitemapXml(
    base,
    {
      videos: [
        { id: 'vid_1', visibility: 'public', archivedAt: null, createdAt: '2026-12-20T00:00:00Z' },
        { id: 'vid_priv', visibility: 'private', archivedAt: null, createdAt: '2026-12-20T00:00:00Z' },
      ] as never,
      users: [
        { username: 'creator_one', restrictionReason: null },
        { username: 'restricted_user', restrictionReason: 'spam' },
      ] as never,
    },
    '2026-12-20',
  );
  assert.match(xml, /<loc>https:\/\/hoppic\.kaydankotze17\.workers\.dev\/<\/loc>/);
  assert.match(xml, /\?v=vid_1/);
  assert.doesNotMatch(xml, /vid_priv/);
  assert.match(xml, /\?u=creator_one/);
  assert.doesNotMatch(xml, /restricted_user/);
});
