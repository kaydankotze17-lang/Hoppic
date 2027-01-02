/**
 * @file src/components/LegalPoliciesView.tsx
 * @description Full-screen, editorial-grade Legal, Trust & Security Policy Centre with zero
 * embedded-box feel, clean left document navigation sidebar, instant search, anchors, and Print/PDF export.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Printer,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { clearHopPicCachesAndReload } from './ErrorBoundary';
import {
  CURRENT_POLICY_VERSION,
  LEGAL_POLICY_DOCUMENTS,
  type LegalPolicyDocument,
} from '../shared/platformEngines';
import type { PrivateAccountDetails } from '../shared/types';

export interface LegalPoliciesViewProps {
  initialDocId?: LegalPolicyDocument['id'];
  currentUser?: PrivateAccountDetails | null;
  onUserUpdated?: (user: PrivateAccountDetails) => void;
  onNavigateSupport?: () => void;
  onNavigateStanding?: () => void;
  onBack?: () => void;
}

function estimateReadingMinutes(doc: LegalPolicyDocument): number {
  const words = doc.sections.reduce((acc, s) => {
    const joined = `${s.heading} ${s.summary} ${s.points.join(' ')}`;
    return acc + joined.split(/\s+/).filter(Boolean).length;
  }, 0);
  return Math.max(2, Math.ceil(words / 185));
}

function slugifySection(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const LegalPoliciesView: React.FC<LegalPoliciesViewProps> = ({
  initialDocId = 'terms',
  currentUser,
  onUserUpdated,
  onNavigateSupport,
  onNavigateStanding,
  onBack,
}) => {
  const [activeDocId, setActiveDocId] = useState<LegalPolicyDocument['id']>(initialDocId);
  const [searchQuery, setSearchQuery] = useState('');
  const [acknowledging, setAcknowledging] = useState(false);
  const [ackMsg, setAckMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveDocId(initialDocId);
  }, [initialDocId]);

  const currentDoc =
    LEGAL_POLICY_DOCUMENTS.find((d) => d.id === activeDocId) || LEGAL_POLICY_DOCUMENTS[0];

  const q = searchQuery.trim().toLowerCase();
  const visibleSections = useMemo(() => {
    if (!q) return currentDoc.sections;
    return currentDoc.sections.filter(
      (sec) =>
        sec.heading.toLowerCase().includes(q) ||
        sec.summary.toLowerCase().includes(q) ||
        sec.points.some((pt) => pt.toLowerCase().includes(q)),
    );
  }, [currentDoc, q]);

  const readingMinutes = useMemo(() => estimateReadingMinutes(currentDoc), [currentDoc]);

  const needsPolicyAck = Boolean(
    currentUser && currentUser.agreedPolicyVersion !== CURRENT_POLICY_VERSION,
  );

  async function handleAgreeCurrentPolicies() {
    if (!currentUser) return;
    setAcknowledging(true);
    setAckMsg(null);
    try {
      const res = await apiRequest<{ user?: PrivateAccountDetails }>(
        '/api/account/acknowledge-updates',
        {
          method: 'POST',
          body: JSON.stringify({ agreeToPolicies: true }),
        },
      );
      if (res.user && onUserUpdated) {
        onUserUpdated(res.user);
      }
      setAckMsg(`Recorded agreement to HopPic Policies v${CURRENT_POLICY_VERSION}.`);
    } finally {
      setAcknowledging(false);
    }
  }

  return (
    <div className="min-h-full w-full bg-[var(--hp-bg)] text-[var(--hp-text)]">
      {/* Full-bleed sticky top bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[var(--hp-bg)]/95 px-4 py-3 backdrop-blur-xl sm:px-8">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/6 px-3 text-xs font-semibold text-white transition hover:bg-white/12 no-print"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--hp-muted)]">
              <Shield className="h-3 w-3 text-[var(--hp-text)]" />
              <span>HopPic Legal &amp; Trust</span>
            </div>
            <div className="truncate text-sm font-bold text-[var(--hp-text)]">
              {currentDoc.title} · v{CURRENT_POLICY_VERSION}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 no-print">
          <div className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
            <input
              type="search"
              aria-label="Search policy clauses"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search document..."
              className="h-9 w-56 rounded-xl border border-white/10 bg-white/5 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-white/25 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white transition hover:bg-white/10 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print / PDF</span>
          </button>
        </div>
      </header>

      {/* Full-screen 2-column reading workspace */}
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 lg:grid-cols-[270px_1fr]">
        {/* Left Navigation Column (All 15 legal docs) */}
        <aside className="border-b border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 py-4 lg:sticky lg:top-[61px] lg:h-[calc(100dvh-61px)] lg:overflow-y-auto lg:border-b-0 lg:border-r no-print">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[var(--hp-muted)]">
            Documents ({LEGAL_POLICY_DOCUMENTS.length})
          </div>
          <nav
            aria-label="Policy documents"
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:flex-col lg:gap-0.5"
          >
            {LEGAL_POLICY_DOCUMENTS.map((doc) => {
              const active = doc.id === currentDoc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setActiveDocId(doc.id);
                    setSearchQuery('');
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition whitespace-nowrap lg:w-full ${
                    active
                      ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)] font-semibold'
                      : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
                  }`}
                >
                  {doc.id === 'security' ? (
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  )}
                  <span className="truncate">{doc.title}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 hidden border-t border-white/10 pt-4 lg:block">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-white/45">
              On This Page
            </div>
            <ul className="space-y-1 text-xs">
              {visibleSections.map((sec) => {
                const anchor = slugifySection(sec.heading);
                return (
                  <li key={anchor}>
                    <a
                      href={`#${anchor}`}
                      className="block rounded-lg px-2 py-1 leading-snug text-white/55 transition hover:bg-white/5 hover:text-white"
                    >
                      {sec.heading}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* Full-screen spacious article reading area */}
        <article className="px-5 py-8 pb-28 sm:px-10 lg:px-16 lg:py-12">
          <div className="max-w-3xl space-y-8">
            {needsPolicyAck && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-4 text-xs no-print">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--hp-text)]">
                    <ShieldCheck className="h-4 w-4 text-[var(--hp-text)]" />
                    <span>Updated Policies Ready for Review (v{CURRENT_POLICY_VERSION})</span>
                  </div>
                  <p className="text-[var(--hp-muted)]">
                    Includes updated disclosures for Privacy, Camera Filters, Instant Updates, Live Safety, Billing, and Bot APIs.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={acknowledging}
                  onClick={() => void handleAgreeCurrentPolicies()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--hp-accent)] px-4 text-xs font-semibold text-[var(--hp-accent-text)] hover:opacity-90 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{acknowledging ? 'Saving...' : 'Agree to Policies'}</span>
                </button>
              </div>
            )}

            {ackMsg && (
              <div className="rounded-xl bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200 ring-1 ring-emerald-400/30">
                {ackMsg}
              </div>
            )}

            {/* Mobile search */}
            <div className="relative sm:hidden no-print">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${currentDoc.title}...`}
                className="h-10 w-full rounded-xl border border-white/10 bg-white/5 pl-9 pr-3 text-xs text-white placeholder:text-white/40"
              />
            </div>

            <header className="border-b border-white/10 pb-6">
              <div className="flex flex-wrap items-center gap-3 text-xs text-white/55">
                <span className="tabular-nums">Updated {currentDoc.lastUpdated}</span>
                <span>·</span>
                <span className="font-mono-nums">v{CURRENT_POLICY_VERSION}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {readingMinutes} min read
                </span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {currentDoc.title}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-white/70">
                {currentDoc.subtitle}
              </p>
            </header>

            <div className="space-y-10">
              {visibleSections.length === 0 ? (
                <p className="py-8 text-sm text-white/55">
                  No sections matched &ldquo;{searchQuery}&rdquo; in {currentDoc.title}.
                </p>
              ) : (
                visibleSections.map((section) => {
                  const anchor = slugifySection(section.heading);
                  return (
                    <section key={section.heading} id={anchor} className="scroll-mt-24 space-y-3">
                      <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-white">
                        <span>{section.heading}</span>
                        <a
                          href={`#${anchor}`}
                          aria-label={`Link to ${section.heading}`}
                          className="text-sm font-normal text-white/30 hover:text-white no-print"
                        >
                          #
                        </a>
                      </h2>
                      <p className="text-sm leading-relaxed text-white/65">{section.summary}</p>
                      <ul className="space-y-3 pt-1 text-[15px] leading-relaxed text-white/88">
                        {section.points.map((pt) => (
                          <li key={pt} className="flex items-start gap-3">
                            <span
                              aria-hidden="true"
                              className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/75"
                            />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })
              )}
            </div>

            <footer className="flex flex-wrap items-center gap-3 border-t border-[var(--hp-border)] pt-8 no-print">
              <button
                type="button"
                onClick={() => void clearHopPicCachesAndReload()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-4 text-xs font-semibold text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Check Updates &amp; Reset Cache</span>
              </button>
              {onNavigateStanding && (
                <button
                  type="button"
                  onClick={onNavigateStanding}
                  className="min-h-[42px] rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] px-5 text-xs font-semibold text-[var(--hp-text)] transition hover:bg-[var(--hp-surface-2)]"
                >
                  Account Standing
                </button>
              )}
              {onNavigateSupport && (
                <button
                  type="button"
                  onClick={onNavigateSupport}
                  className="min-h-[42px] rounded-xl bg-[var(--hp-accent)] px-5 text-xs font-semibold text-[var(--hp-accent-text)] transition hover:opacity-90"
                >
                  Visit Support Centre
                </button>
              )}
            </footer>
          </div>
        </article>
      </div>
    </div>
  );
};
