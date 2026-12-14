/**
 * @file src/components/LegalPoliciesView.tsx
 * @description Clean, mobile-friendly Legal & Policy pages (Terms of Service, Privacy Policy,
 * Community Guidelines, and Platform Enforcement Policy) with section navigation and update dates.
 */

import React, { useState } from 'react';
import { LEGAL_POLICY_DOCUMENTS, type LegalPolicyDocument } from '../shared/platformEngines';

export interface LegalPoliciesViewProps {
  initialDocId?: LegalPolicyDocument['id'];
  onNavigateSupport?: () => void;
  onNavigateStanding?: () => void;
  onBack?: () => void;
}

export const LegalPoliciesView: React.FC<LegalPoliciesViewProps> = ({
  initialDocId = 'terms',
  onNavigateSupport,
  onNavigateStanding,
  onBack,
}) => {
  const [activeDocId, setActiveDocId] = useState<LegalPolicyDocument['id']>(initialDocId);
  const currentDoc =
    LEGAL_POLICY_DOCUMENTS.find((d) => d.id === activeDocId) || LEGAL_POLICY_DOCUMENTS[0];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--hp-text)]">
            Legal & Platform Policies
          </h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Clear standards governing HopPic accounts, privacy, safety, and fair enforcement.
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

      {/* Document selector tabs */}
      <nav
        aria-label="Policy documents"
        className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-surface)] p-1.5"
      >
        {LEGAL_POLICY_DOCUMENTS.map((doc) => {
          const active = doc.id === currentDoc.id;
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => setActiveDocId(doc.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[var(--hp-brand)] text-white'
                  : 'text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]'
              }`}
            >
              {doc.title}
            </button>
          );
        })}
      </nav>

      {/* Selected Policy Article */}
      <article className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 sm:p-8">
        <header className="border-b border-[var(--hp-border)] pb-5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--hp-muted)]">
            <span>HopPic Policy Centre</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Last updated: {currentDoc.lastUpdated}</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-semibold text-[var(--hp-text)]">
            {currentDoc.title}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--hp-muted)]">
            {currentDoc.subtitle}
          </p>
        </header>

        <div className="mt-6 space-y-8">
          {currentDoc.sections.map((section) => (
            <section key={section.heading} className="border-b border-[var(--hp-border)] pb-6 last:border-b-0 last:pb-0">
              <h3 className="text-lg font-semibold text-[var(--hp-text)]">{section.heading}</h3>
              <p className="mt-1.5 text-sm text-[var(--hp-muted)]">{section.summary}</p>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[var(--hp-text)]">
                {section.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--hp-brand)]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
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
                className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap"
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
