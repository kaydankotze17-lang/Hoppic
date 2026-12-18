/**
 * @file src/components/LegalPoliciesView.tsx
 * @description Clean, mobile-friendly Legal & Policy Centre supporting all 8 HopPic policy documents,
 * keyword search filtering, policy version status, and 1-click user acknowledgement.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileText, Search, ShieldCheck } from 'lucide-react';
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
    <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-24 sm:px-6 lg:px-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--hp-text)]">
            Legal &amp; Platform Policy Centre
          </h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Expanded standards governing HopPic accounts, privacy, Community Guidelines, DMCA, youth safety, and fair enforcement (v{CURRENT_POLICY_VERSION}).
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] transition-colors hover:bg-[var(--hp-surface-2)] whitespace-nowrap shrink-0"
          >
            Back to HopPic
          </button>
        )}
      </div>

      {needsPolicyAck && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#00CFFF]/40 bg-[#1677FF]/15 p-4 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold text-[#B8E7FF]">
              <ShieldCheck className="h-4 w-4 text-[#00CFFF]" />
              <span>Updated Policies Available (v{CURRENT_POLICY_VERSION})</span>
            </div>
            <p className="text-[var(--hp-muted)]">
              Review our extended Privacy Policy, Community Guidelines, Copyright/DMCA, and Youth Safety terms, then confirm below.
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

      {/* Document selector tabs (horizontally scrollable on small mobile, wrapping cleanly on desktop) */}
      <nav
        aria-label="Policy documents"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1.5 sm:flex-wrap"
      >
        {LEGAL_POLICY_DOCUMENTS.map((doc) => {
          const active = doc.id === currentDoc.id;
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => setActiveDocId(doc.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1677FF] text-white'
                  : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
              }`}
            >
              {doc.title}
            </button>
          );
        })}
      </nav>

      {/* Search within selected policy document */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--hp-muted)]" />
        <input
          type="search"
          aria-label="Search policy clauses"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Search inside ${currentDoc.title} (e.g. encryption, DMCA, age, retention, appeals)...`}
          className="min-h-[42px] w-full rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] pl-10 pr-4 text-xs text-[var(--hp-text)] placeholder:text-[var(--hp-muted)]"
        />
      </div>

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
          </div>
          <h2 className="mt-2 font-display text-2xl font-semibold text-[var(--hp-text)]">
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
            visibleSections.map((section) => (
              <section
                key={section.heading}
                className="border-b border-[var(--hp-border)] pb-6 last:border-b-0 last:pb-0"
              >
                <h3 className="text-lg font-semibold text-[var(--hp-text)]">{section.heading}</h3>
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
            ))
          )}
        </div>

        {(onNavigateStanding || onNavigateSupport) && (
          <footer className="mt-8 flex flex-wrap items-center gap-3 border-t border-[var(--hp-border)] pt-5">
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
  );
};
