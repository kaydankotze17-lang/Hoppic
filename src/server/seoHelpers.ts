/**
 * @file src/server/seoHelpers.ts
 * @description Shared, runtime-agnostic SEO helpers for both Cloudflare Workers (`src/worker.ts`)
 * and Express (`server.ts`). Generates dynamic `robots.txt`, `sitemap.xml`, extracts clean
 * verification tokens from pasted HTML tags/codes, and injects server-side `<meta>` tags into
 * raw HTML so Google Search Console & Bingbot see them without executing JavaScript.
 */

import type { StoredDatabase } from './storeCore';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeVerificationToken(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 140);
}

/**
 * Accepts any of:
 * - Full HTML meta tag: `<meta name="google-site-verification" content="TOKEN" />`
 * - Smart-quoted or unquoted meta tag
 * - DNS TXT value: `google-site-verification=TOKEN`
 * - Bare verification token: `TOKEN`
 */
export function extractVerificationToken(rawInput: unknown): string | null {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return null;

  // 1. HTML meta tag: content="..." | content='...' | content=unquoted
  const quotedMatch = raw.match(/content\s*=\s*["'“”‘’]([^"'“”‘’]+)["'“”‘’]/i);
  if (quotedMatch?.[1]) {
    const token = sanitizeVerificationToken(quotedMatch[1].trim());
    return token || null;
  }
  const unquotedMatch = raw.match(/content\s*=\s*([^\s/>]+)/i);
  if (unquotedMatch?.[1]) {
    const token = sanitizeVerificationToken(unquotedMatch[1].trim());
    return token || null;
  }

  // 2. DNS TXT style: google-site-verification=TOKEN or msvalidate.01=TOKEN
  const dnsMatch = raw.match(/^(?:google-site-verification|msvalidate\.01)\s*=\s*(.+)$/i);
  if (dnsMatch?.[1]) {
    const token = sanitizeVerificationToken(dnsMatch[1].trim());
    return token || null;
  }

  // 3. Bare token
  const token = sanitizeVerificationToken(raw);
  return token || null;
}

export function resolveSeoBaseUrl(
  fallbackOrigin: string,
  configPublicAppUrl?: string | null,
): string {
  if (configPublicAppUrl && /^https?:\/\//i.test(configPublicAppUrl.trim())) {
    return configPublicAppUrl.trim().replace(/\/+$/, '');
  }
  return fallbackOrigin.trim().replace(/\/+$/, '');
}

export function buildRobotsTxt(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /auth/callback',
    '',
    `Sitemap: ${cleanBase}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(
  baseUrl: string,
  db?: Pick<StoredDatabase, 'videos' | 'users'> | null,
  todayOverride?: string,
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const today = todayOverride || new Date().toISOString().slice(0, 10);
  const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
    { loc: `${base}/`, lastmod: today, changefreq: 'hourly', priority: '1.0' },
    { loc: `${base}/?tab=discover`, lastmod: today, changefreq: 'hourly', priority: '0.9' },
    { loc: `${base}/?tab=friends`, lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: `${base}/?tab=store`, lastmod: today, changefreq: 'daily', priority: '0.8' },
    { loc: `${base}/?tab=live`, lastmod: today, changefreq: 'hourly', priority: '0.8' },
    { loc: `${base}/?tab=legal&doc=privacy`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: `${base}/?tab=legal&doc=terms`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: `${base}/?tab=legal&doc=guidelines`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { loc: `${base}/?tab=legal&doc=security`, lastmod: today, changefreq: 'monthly', priority: '0.5' },
  ];

  if (db) {
    for (const vid of db.videos
      .filter((v) => v.visibility === 'public' && !v.archivedAt)
      .slice(0, 40)) {
      const mod = (vid.createdAt || today).slice(0, 10);
      urls.push({
        loc: `${base}/?v=${encodeURIComponent(vid.id)}`,
        lastmod: mod,
        changefreq: 'weekly',
        priority: '0.6',
      });
    }
    for (const u of db.users.filter((usr) => !usr.restrictionReason && usr.username).slice(0, 25)) {
      urls.push({
        loc: `${base}/?u=${encodeURIComponent(u.username)}`,
        lastmod: today,
        changefreq: 'weekly',
        priority: '0.5',
      });
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      (u) =>
        `  <url><loc>${escapeXml(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
    ),
    '</urlset>',
  ].join('\n');
}

export interface InjectSeoOptions {
  baseUrl: string;
  googleSiteVerification?: string | null;
  bingSiteVerification?: string | null;
}

/**
 * Strips any previously injected canonical / og:url / verification tags and
 * writes fresh ones straight into the raw HTML `<head>` so search crawlers see
 * them on the initial HTTP response without running JavaScript.
 */
export function injectSeoIntoHtml(html: string, opts: InjectSeoOptions): string {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const googleToken = extractVerificationToken(opts.googleSiteVerification);
  const bingToken = extractVerificationToken(opts.bingSiteVerification);

  const cleaned = html
    .replace(/<link[^>]*rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]*property=["']og:url["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]*name=["']google-site-verification["'][^>]*>\s*/gi, '')
    .replace(/<meta[^>]*name=["']msvalidate\.01["'][^>]*>\s*/gi, '');

  const extras: string[] = [
    `<link rel="canonical" href="${escapeXml(base)}/" />`,
    `<meta property="og:url" content="${escapeXml(base)}/" />`,
  ];
  if (googleToken) {
    extras.push(`<meta name="google-site-verification" content="${escapeXml(googleToken)}" />`);
  }
  if (bingToken) {
    extras.push(`<meta name="msvalidate.01" content="${escapeXml(bingToken)}" />`);
  }

  const block = `    ${extras.join('\n    ')}\n  </head>`;
  if (/<\/head>/i.test(cleaned)) {
    return cleaned.replace(/<\/head>/i, block);
  }
  return `${cleaned}\n${extras.join('\n')}`;
}
