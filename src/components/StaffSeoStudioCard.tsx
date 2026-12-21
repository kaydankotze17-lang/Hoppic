/**
 * @file src/components/StaffSeoStudioCard.tsx
 * @description Dedicated Search Indexing & SEO Studio for HopPic Staff Dashboard.
 * Includes live status checks, copy-ready URLs/meta tags, verification code saver
 * (auto-extracts token from pasted Google/Bing HTML meta tags), and a clear
 * step-by-step tutorial to get HopPic indexed on Google & Bing.
 */

import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe2,
  Info,
  SearchCheck,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { PlatformConfigState } from '../shared/types';

interface StaffSeoStudioCardProps {
  config: PlatformConfigState;
  isFounder: boolean;
  onConfigUpdated: (config: PlatformConfigState) => void;
}

export const StaffSeoStudioCard: React.FC<StaffSeoStudioCardProps> = ({
  config,
  isFounder,
  onConfigUpdated,
}) => {
  const [googleCode, setGoogleCode] = useState(config.googleSiteVerification || '');
  const [bingCode, setBingCode] = useState(config.bingSiteVerification || '');
  const [liveUrl, setLiveUrl] = useState(config.publicAppUrl || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkingRaw, setCheckingRaw] = useState(false);
  const [rawCheckResult, setRawCheckResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [checkingSitemap, setCheckingSitemap] = useState(false);

  const detectedOrigin = useMemo(() => {
    const cleanCustom = (config.publicAppUrl || '').trim().replace(/\/+$/, '');
    if (cleanCustom) return cleanCustom;
    if (typeof window !== 'undefined' && window.location.origin) {
      return window.location.origin;
    }
    return 'https://your-hoppic-domain.com';
  }, [config.publicAppUrl]);

  const isPreviewHost = useMemo(() => {
    return /ais-(dev|pre)-|localhost|127\.0\.0\.1/i.test(detectedOrigin);
  }, [detectedOrigin]);

  const sitemapUrl = `${detectedOrigin}/sitemap.xml`;
  const robotsUrl = `${detectedOrigin}/robots.txt`;
  const sampleGoogleTag = `<meta name="google-site-verification" content="${
    googleCode.trim() || 'YOUR_GOOGLE_VERIFICATION_CODE'
  }" />`;

  function handleCopy(key: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  }

  async function handleSaveSeo(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, string | null> = {
        googleSiteVerification: googleCode.trim() || null,
        bingSiteVerification: bingCode.trim() || null,
      };
      if (liveUrl.trim()) {
        payload['publicAppUrl'] = liveUrl.trim();
      }
      const res = await apiRequest<{ config: PlatformConfigState }>('/api/admin/config', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onConfigUpdated(res.config);
      setGoogleCode(res.config.googleSiteVerification || '');
      setBingCode(res.config.bingSiteVerification || '');
      setRawCheckResult(null);
      setNotice(
        'Search Console verification tags saved! Click "Test Live HTML" below to confirm the raw tag is live on this server before hitting Verify in Google.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save SEO verification settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCheckRawHtml() {
    setCheckingRaw(true);
    setRawCheckResult(null);
    try {
      const res = await fetch(`${window.location.origin}/?_seo_check=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'text/html' },
      });
      const html = await res.text();
      const match = html.match(
        /<meta[^>]*name=["']google-site-verification["'][^>]*content=["']([^"']+)["']/i,
      );
      if (match?.[1]) {
        const expected = (googleCode.trim().match(/content\s*=\s*["']([^"']+)["']/i)?.[1] || googleCode.trim()).replace(/[^a-zA-Z0-9._-]/g, '');
        if (!expected || match[1] === expected) {
          setRawCheckResult({
            ok: true,
            message: `Live in raw HTML! Found token "${match[1].slice(0, 18)}${match[1].length > 18 ? '…' : ''}" — Google Search Console can verify it right now.`,
          });
        } else {
          setRawCheckResult({
            ok: false,
            message: `Found a different token ("${match[1].slice(0, 18)}…") in raw HTML. Save your new tag and redeploy the Cloudflare Worker if needed.`,
          });
        }
      } else {
        setRawCheckResult({
          ok: false,
          message:
            'Not found in raw HTML yet. On Cloudflare Workers (*.workers.dev), redeploy the latest Worker so the server injects the <meta> tag before JavaScript runs (or set GOOGLE_SITE_VERIFICATION in Cloudflare Variables).',
        });
      }
    } catch {
      setRawCheckResult({
        ok: false,
        message: 'Could not fetch raw HTML to check right now. Confirm your live site loads normally.',
      });
    } finally {
      setCheckingRaw(false);
    }
  }

  async function handleCheckSitemap() {
    setCheckingSitemap(true);
    setRawCheckResult(null);
    try {
      const res = await fetch(`${window.location.origin}/sitemap.xml?_t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/xml,text/xml' },
      });
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      const trimmed = text.trim();
      const looksXml =
        trimmed.startsWith('<?xml') &&
        trimmed.includes('<urlset') &&
        trimmed.includes('</urlset>') &&
        !contentType.toLowerCase().includes('text/html');
      if (res.ok && looksXml) {
        const count = (trimmed.match(/<url>/g) || []).length;
        setRawCheckResult({
          ok: true,
          message: `Sitemap XML is healthy! HTTP ${res.status} (${contentType || 'application/xml'}) with ${count} indexable URLs. Submit "sitemap.xml" inside Google Search Console → Sitemaps.`,
        });
      } else {
        setRawCheckResult({
          ok: false,
          message: `Sitemap returned HTTP ${res.status} (${contentType || 'unknown'}) instead of valid XML. Redeploy the latest Cloudflare Worker (with /sitemap.xml in run_worker_first) so Google receives XML instead of the SPA HTML page.`,
        });
      }
    } catch {
      setRawCheckResult({
        ok: false,
        message: 'Could not fetch /sitemap.xml from this origin.',
      });
    } finally {
      setCheckingSitemap(false);
    }
  }

  const readinessChecks = [
    {
      label: 'Indexable Meta Tags',
      detail: 'index, follow + title, description & keywords active',
      ok: true,
    },
    {
      label: 'robots.txt Ready',
      detail: 'Allows crawlers on all public pages, blocks /api/',
      ok: true,
      href: robotsUrl,
    },
    {
      label: 'Dynamic sitemap.xml',
      detail: 'Auto-includes pages, legal docs, videos & creators',
      ok: true,
      href: sitemapUrl,
    },
    {
      label: 'OpenGraph & JSON-LD',
      detail: 'Rich Google snippet schema & Discord/X share cards',
      ok: true,
    },
    {
      label: 'Google Verification Code',
      detail: config.googleSiteVerification ? 'Verified tag active in <head>' : 'Paste your code below to activate',
      ok: Boolean(config.googleSiteVerification),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="overflow-hidden rounded-2xl border border-[#00CFFF]/35 bg-gradient-to-br from-[#071426] via-[#0d223e] to-[#081931] p-5 sm:p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <SearchCheck className="h-5 w-5 text-[#00CFFF]" />
              <h2 className="text-lg font-extrabold tracking-tight">Search Engine Indexing &amp; SEO Studio</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#B8E7FF]/85">
              HopPic already has automatic SEO tags, dynamic <code className="text-[#00CFFF]">sitemap.xml</code>,{' '}
              <code className="text-[#00CFFF]">robots.txt</code>, and Google rich-result Schema built in. Follow the 5 quick steps below to get listed on Google &amp; Bing search results.
            </p>
          </div>
          <a
            href="https://search.google.com/search-console"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#1677FF] to-[#00CFFF] px-4 text-xs font-extrabold text-[#071426] hover:opacity-95"
          >
            <span>Open Google Search Console</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {isPreviewHost && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-xs text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              <strong>Important:</strong> Google will NOT verify or rank private preview links (<code className="text-amber-200">localhost</code> or <code className="text-amber-200">ais-dev</code>). Your free Cloudflare URL (e.g. <code className="text-amber-200">https://hoppic.kaydankotze17.workers.dev</code>) <strong>does work</strong> — no paid domain needed! Save that URL below and submit it using Google Search Console&rsquo;s <strong>URL prefix</strong> option.
            </span>
          </div>
        )}

        {/* Live Readiness Checklist */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {readinessChecks.map((item) => (
            <div
              key={item.label}
              className={`rounded-xl border p-3 text-xs ${
                item.ok
                  ? 'border-emerald-400/35 bg-emerald-500/10'
                  : 'border-amber-400/35 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${item.ok ? 'text-emerald-400' : 'text-amber-300'}`}
                />
                {item.href && (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] font-bold text-[#00CFFF] hover:underline"
                  >
                    Open
                  </a>
                )}
              </div>
              <div className="mt-2 font-bold text-white">{item.label}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#B8E7FF]/75">{item.detail}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 1-Click Copy Links Box */}
      <div className="rounded-2xl border border-[#123B68] bg-[#091b33] p-5 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Copy className="h-4 w-4 text-[#00CFFF]" />
          <span>Quick Copy URLs &amp; Tags for Google / Bing</span>
        </h3>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {[
            { key: 'site', label: 'Homepage URL (URL-Prefix)', value: `${detectedOrigin}/` },
            { key: 'sitemap', label: 'Sitemap URL (Submit in GSC)', value: sitemapUrl },
            { key: 'robots', label: 'Robots.txt URL', value: robotsUrl },
            { key: 'meta', label: 'HTML Meta Tag Preview', value: sampleGoogleTag },
          ].map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#123B68] bg-[#050f1e] p-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#75AFFF]">
                  {row.label}
                </div>
                <div className="mt-0.5 truncate font-mono-nums text-xs text-white">{row.value}</div>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(row.key, row.value)}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#00CFFF]/45 bg-[#00CFFF]/15 px-3 text-xs font-bold text-[#B8E7FF] hover:bg-[#00CFFF]/25"
              >
                {copiedKey === row.key ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === row.key ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Verification Code Form */}
      <form
        onSubmit={(e) => void handleSaveSeo(e)}
        className="rounded-2xl border border-[#123B68] bg-[#091b33] p-5 space-y-4"
      >
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Globe2 className="h-4 w-4 text-[#00CFFF]" />
            <span>Paste Your Search Engine Verification Codes</span>
          </h3>
          <p className="mt-0.5 text-xs text-[#B8E7FF]/75">
            You can paste either the <strong>full HTML tag</strong> (<code className="text-[#00CFFF]">&lt;meta name=&quot;google-site-verification&quot; content=&quot;...&quot; /&gt;</code>) or just the code itself — HopPic extracts and saves it safely.
          </p>
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
            <Check className="h-4 w-4" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="seo-live-url" className="text-xs font-semibold text-[#B8E7FF]">
              Live Public Domain URL
            </label>
            <input
              id="seo-live-url"
              type="url"
              disabled={!isFounder}
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              placeholder="https://your-app.workers.dev"
              className="min-h-[42px] w-full rounded-xl border border-[#123B68] bg-[#050f1e] px-3 text-xs text-white disabled:opacity-60"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="seo-google-code" className="text-xs font-semibold text-[#B8E7FF]">
              Google Search Console Code / Tag
            </label>
            <input
              id="seo-google-code"
              type="text"
              disabled={!isFounder}
              value={googleCode}
              onChange={(e) => setGoogleCode(e.target.value)}
              placeholder="Paste full <meta> tag or code..."
              className="min-h-[42px] w-full rounded-xl border border-[#123B68] bg-[#050f1e] px-3 font-mono-nums text-xs text-white disabled:opacity-60"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="seo-bing-code" className="text-xs font-semibold text-[#B8E7FF]">
              Bing Webmaster Code (Optional)
            </label>
            <input
              id="seo-bing-code"
              type="text"
              disabled={!isFounder}
              value={bingCode}
              onChange={(e) => setBingCode(e.target.value)}
              placeholder="msvalidate.01 code..."
              className="min-h-[42px] w-full rounded-xl border border-[#123B68] bg-[#050f1e] px-3 font-mono-nums text-xs text-white disabled:opacity-60"
            />
          </div>
        </div>

        {rawCheckResult && (
          <div
            className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              rawCheckResult.ok
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-100'
            }`}
          >
            {rawCheckResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            )}
            <span>{rawCheckResult.message}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#75AFFF]">
            {isFounder
              ? 'Injected directly into raw server HTML (Cloudflare Worker & Express) — no custom domain required.'
              : 'Only the Founder account can edit global SEO verification codes.'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCheckSitemap()}
              disabled={checkingSitemap}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
            >
              <Globe2 className="h-3.5 w-3.5" />
              <span>{checkingSitemap ? 'Checking XML...' : 'Test Sitemap XML'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCheckRawHtml()}
              disabled={checkingRaw}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#00CFFF]/45 bg-[#00CFFF]/10 px-4 text-xs font-bold text-[#B8E7FF] hover:bg-[#00CFFF]/20 disabled:opacity-50"
            >
              <SearchCheck className="h-3.5 w-3.5" />
              <span>{checkingRaw ? 'Checking HTML...' : 'Test Live HTML'}</span>
            </button>
            {isFounder && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1677FF] px-5 text-xs font-bold text-white hover:bg-[#125ecc] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save Verification Tags'}</span>
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Step-by-Step Beginner Tutorial */}
      <div className="rounded-2xl border border-[#123B68] bg-[#091b33] p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">
          Step-by-Step Guide: Get HopPic on Google Search Results
        </h3>
        <ol className="space-y-2.5 text-xs text-[#B8E7FF]/90">
          {[
            {
              step: '1',
              title: 'Use your live Workers URL (free!) or custom domain',
              desc: 'No paid domain needed — your live https://*.workers.dev URL works with Google Search Console. Save that exact https:// URL (no trailing slash) in the box above and make sure your latest Cloudflare Worker is deployed.',
            },
            {
              step: '2',
              title: 'Open Google Search Console & Add Property',
              desc: 'Go to search.google.com/search-console, sign in with your Google account, click Add Property, pick "URL prefix" (NOT Domain), and paste your full live Homepage URL (use the Copy button above).',
            },
            {
              step: '3',
              title: 'Verify with HTML Tag (zero coding needed!)',
              desc: 'Pick the "HTML tag" verification method, copy the <meta name="google-site-verification" ...> tag, paste it into the Google Code box above, and click Save Verification Tags. Click "Test Live HTML" to confirm it appears in the raw page source, then click Verify in Google Search Console.',
            },
            {
              step: '4',
              title: 'Submit your Sitemap',
              desc: 'Inside Google Search Console, click "Sitemaps" on the left menu, type sitemap.xml, and hit Submit. Google will now automatically discover your homepage, Discover page, Communities, HopStore, and public videos.',
            },
            {
              step: '5',
              title: 'Request Indexing (Speed Boost!)',
              desc: 'Paste your Homepage URL into the top search bar ("Inspect any URL") in Search Console, click "Test Live URL", then click "Request Indexing". Sites normally begin appearing on Google within 2–7 days!',
            },
          ].map((item) => (
            <li
              key={item.step}
              className="flex gap-3 rounded-xl border border-[#123B68]/80 bg-[#050f1e]/80 p-3.5"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#1677FF] to-[#00CFFF] font-mono-nums text-xs font-extrabold text-[#071426]">
                {item.step}
              </span>
              <div>
                <div className="font-bold text-white">{item.title}</div>
                <p className="mt-0.5 leading-relaxed text-[#B8E7FF]/80">{item.desc}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="rounded-xl border border-[#123B68] bg-[#071426] p-3 text-[11px] text-[#9CC5FF]">
          <strong>Bonus — Bing / Yahoo / DuckDuckGo:</strong> Go to{' '}
          <a
            href="https://www.bing.com/webmasters"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#00CFFF] underline"
          >
            bing.com/webmasters
          </a>{' '}
          and click &ldquo;Import from Google Search Console&rdquo; — it pulls your verified HopPic site automatically in 1 click!
        </div>
      </div>
    </div>
  );
};
