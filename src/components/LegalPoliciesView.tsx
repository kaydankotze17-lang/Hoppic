/**
 * @file src/components/LegalPoliciesView.tsx
 * @description Upgraded Legal, Security & Policy Centre with full Security & Trust Center,
 * sticky Table of Contents, reading-time estimator, section anchors, keyword search, and Print/PDF export.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Printer,
  Search,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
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
    <div className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:px-8 space-y-5">
      {/* Upgraded Executive Legal & Security Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--hp-border-strong)] bg-gradient-to-r from-[#0d223e] via-[#102d52] to-[#0b1f3a] p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#00CFFF]/15 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#00CFFF]/35 bg-[#00CFFF]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#B8E7FF]">
              <Shield className="h-3.5 w-3.5 text-[#00CFFF]" />
              <span>HopPic Trust, Security &amp; Legal Hub</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Legal &amp; Security Policy Centre
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm text-[#9CC5FF]">
              Complete documentation covering Terms of Service, Privacy Rights, Security Architecture, Anti-Abuse rules, Copyright/DMCA, Youth Safety, and Versioned Changelogs ({LEGAL_POLICY_DOCUMENTS.length} documents · v{CURRENT_POLICY_VERSION}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / Save PDF</span>
            </button>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[40px] rounded-xl bg-[#00CFFF] px-4 text-xs font-bold text-[#071426] transition hover:bg-[#75AFFF] whitespace-nowrap"
              >
                Back to HopPic
              </button>
            )}
          </div>
        </div>
      </div>

      {needsPolicyAck && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#00CFFF]/40 bg-[#1677FF]/15 p-4 text-xs no-print">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold text-[#B8E7FF]">
              <ShieldCheck className="h-4 w-4 text-[#00CFFF]" />
              <span>Updated Policies Available (v{CURRENT_POLICY_VERSION})</span>
            </div>
            <p className="text-[var(--hp-muted)]">
              Review our expanded Privacy Policy, Security &amp; Trust Center, Community Guidelines, and Acceptable Use terms, then confirm below.
            </p>
          </div>
          <button
            type="button"
            disabled={acknowledging}
            onClick={() => void handleAgreeCurrentPolicies()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#00CFFF] px-4 text-xs font-bold text-[#071426] hover:bg-[#75AFFF] disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{acknowledging ? 'Saving...' : 'Agree to Updated Policies'}</span>
          </button>
        </div>
      )}

      {ackMsg && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
          {ackMsg}
        </div>
      )}

      {/* Document Selector Bar */}
      <nav
        aria-label="Policy documents"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1.5 sm:flex-wrap no-print"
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
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1677FF] text-white shadow-sm'
                  : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
              }`}
            >
              {doc.id === 'security' && <Shield className="h-3.5 w-3.5" />}
              <span>{doc.title}</span>
            </button>
          );
        })}
      </nav>

      {/* Search within selected policy document */}
      <div className="relative no-print">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
        <input
          type="search"
          aria-label="Search policy clauses"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Search inside ${currentDoc.title} (e.g. encryption, RBAC, XP, DMCA, age, retention, appeals)...`}
          className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]"
        />
      </div>

      {/* Main 2-Column Layout: Sticky TOC Sidebar + Article */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block no-print">
          <div className="sticky top-4 rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--hp-muted)]">
              On This Page
            </div>
            <ul className="space-y-1.5 text-xs">
              {visibleSections.map((sec) => {
                const anchor = slugifySection(sec.heading);
                return (
                  <li key={anchor}>
                    <a
                      href={`#${anchor}`}
                      className="block rounded-lg px-2 py-1.5 leading-snug text-[var(--hp-muted)] transition hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
                    >
                      {sec.heading}
                    </a>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-[var(--hp-border)] pt-3 text-[11px] text-[var(--hp-muted)] space-y-1">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#00CFFF]" />
                <span>~{readingMinutes} min read</span>
              </div>
              <div className="font-mono-nums">Sections: {currentDoc.sections.length}</div>
            </div>
          </div>
        </aside>

        {/* Selected Policy Article */}
        <article className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 sm:p-8">
          <header className="border-b border-[var(--hp-border)] pb-5">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--hp-muted)]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#00CFFF]">
                <FileText className="h-3.5 w-3.5" />
                HopPic Policy Centre
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Last updated: {currentDoc.lastUpdated}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">Version {CURRENT_POLICY_VERSION}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {readingMinutes} min read
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-[var(--hp-text)]">
              {currentDoc.title}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--hp-muted)]">
              {currentDoc.subtitle}
            </p>
          </header>

          <div className="mt-6 space-y-8">
            {visibleSections.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--hp-muted)]">
                No sections matched &ldquo;{searchQuery}&rdquo; in {currentDoc.title}.
              </p>
            ) : (
              visibleSections.map((section) => {
                const anchor = slugifySection(section.heading);
                return (
                  <section
                    key={section.heading}
                    id={anchor}
                    className="scroll-mt-6 border-b border-[var(--hp-border)] pb-6 last:border-b-0 last:pb-0"
                  >
                    <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--hp-text)]">
                      <span>{section.heading}</span>
                      <a
                        href={`#${anchor}`}
                        aria-label={`Link to ${section.heading}`}
                        className="text-xs font-normal text-[var(--hp-muted)] opacity-50 hover:opacity-100 no-print"
                      >
                        #
                      </a>
                    </h3>
                    <p className="mt-1.5 text-sm text-[var(--hp-muted)]">{section.summary}</p>
                    <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[var(--hp-text)]">
                      {section.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00CFFF]"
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

          {(onNavigateStanding || onNavigateSupport) && (
            <footer className="mt-8 flex flex-wrap items-center gap-3 border-t border-[var(--hp-border)] pt-5 no-print">
              {onNavigateStanding && (
                <button
                  type="button"
                  onClick={onNavigateStanding}
                  className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
                >
                  Check Account Standing
                </button>
              )}
              {onNavigateSupport && (
                <button
                  type="button"
                  onClick={onNavigateSupport}
                  className="min-h-[44px] rounded-xl bg-[#1677FF] px-4 py-2 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap"
                >
                  Visit Support Centre
                </button>
              )}
            </footer>
          )}
        </article>
      </div>
    </div>
  );
};
