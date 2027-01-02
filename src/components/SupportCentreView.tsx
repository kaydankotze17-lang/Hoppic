/**
 * @file src/components/SupportCentreView.tsx
 * @description HopPic Support Centre ("You're not alone.") with 6 support categories,
 * honest confidentiality boundaries, regional lifelines, and manual country correction.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import {
  COUNTRY_NAMES_MAP,
  SUPPORT_CATEGORIES,
  SUPPORT_PRIMARY_MESSAGE,
  getSupportResourcesForCountry,
  type RegionalSupportDirectory,
} from '../shared/platformEngines';
import { CustomSelect } from './ui/CustomSelect';

export interface SupportCentreViewProps {
  onOpenReportModal: () => void;
  onOpenPolicies: () => void;
  onOpenAi?: () => void;
  onBack?: () => void;
}

export const SupportCentreView: React.FC<SupportCentreViewProps> = ({
  onOpenReportModal,
  onOpenPolicies,
  onOpenAi,
  onBack,
}) => {
  const [countryCode, setCountryCode] = useState<string>('US');
  const [directory, setDirectory] = useState<RegionalSupportDirectory>(() =>
    getSupportResourcesForCountry('US'),
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchResources = useCallback(async (requestedCountry?: string) => {
    try {
      const qs = requestedCountry ? `?country=${encodeURIComponent(requestedCountry)}` : '';
      const res = await apiRequest<{
        detectedCountry: { countryCode: string; countryName: string };
        directory: RegionalSupportDirectory;
      }>(`/api/support/resources${qs}`);
      setCountryCode(res.detectedCountry.countryCode);
      setDirectory(res.directory);
    } catch {
      if (requestedCountry) {
        setDirectory(getSupportResourcesForCountry(requestedCountry));
      }
    }
  }, []);

  useEffect(() => {
    void fetchResources();
  }, [fetchResources]);

  const handleCountryChange = async (nextCode: string) => {
    setCountryCode(nextCode);
    setStatusMessage(null);
    try {
      await apiRequest('/api/region/override', {
        method: 'POST',
        body: JSON.stringify({ countryCode: nextCode, reason: 'Corrected country inside Support Centre' }),
      });
      await fetchResources(nextCode);
      setStatusMessage(`Updated support directory for ${COUNTRY_NAMES_MAP[nextCode] || nextCode}.`);
    } catch {
      setDirectory(getSupportResourcesForCountry(nextCode));
    }
  };

  const countryOptions = [
    ...Object.entries(COUNTRY_NAMES_MAP).map(([code, name]) => ({
      value: code,
      label: `${name} (${code})`,
    })),
    { value: 'GLOBAL', label: 'International / Other Region' },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[var(--hp-text)]">Support Centre</h1>
          <p className="mt-1 text-sm text-[var(--hp-muted)]">
            Confidential resources, bullying protection, and trusted help channels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenAi && (
            <button
              type="button"
              onClick={onOpenAi}
              className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 py-2 text-sm font-semibold text-[var(--hp-accent-text)] hover:brightness-110 whitespace-nowrap"
            >
              Open HopPic AI
            </button>
          )}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
            >
              Return to HopPic
            </button>
          )}
        </div>
      </div>

      {/* Primary Compassionate Message */}
      <section className="hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6 sm:p-8">
        <p className="max-w-3xl font-display text-xl font-medium leading-relaxed text-[var(--hp-text)] sm:text-2xl">
          {SUPPORT_PRIMARY_MESSAGE}
        </p>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--hp-muted)]">
          Visiting this page is private and is never logged as an account warning or moderation violation.
        </p>
      </section>

      {/* 6 Support Categories */}
      <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {SUPPORT_CATEGORIES.map((cat) => (
          <div
            key={cat.id}
            className="hp-panel-surface flex flex-col justify-between rounded-2xl border border-[var(--hp-border)] p-5"
          >
            <div>
              <h2 className="text-base font-semibold text-[var(--hp-text)]">{cat.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--hp-muted)]">{cat.description}</p>
              <p className="mt-2 text-xs leading-relaxed text-[var(--hp-text)]">{cat.guidance}</p>
            </div>
            <div className="mt-4 pt-2">
              {cat.actionTarget === 'report' ? (
                <button
                  type="button"
                  onClick={onOpenReportModal}
                  className="min-h-[44px] w-full rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-sm font-medium text-[var(--hp-accent-text)] hover:opacity-90"
                >
                  {cat.actionLabel}
                </button>
              ) : cat.actionTarget === 'emergency' ? (
                <a
                  href="#regional-lifelines"
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--hp-danger-border)] bg-[var(--hp-danger-bg)] px-4 py-2 text-sm font-medium text-[var(--hp-danger-text)]"
                >
                  Emergency: {directory.emergencyNumber}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (cat.id === 'online_safety') {
                      onOpenPolicies();
                    } else {
                      document.getElementById('regional-lifelines')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--hp-border-strong)] px-4 py-2 text-sm font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)]"
                >
                  {cat.actionLabel}
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      {/* Regional Resources + Country Correction */}
      <section
        id="regional-lifelines"
        className="mt-6 hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hp-border)] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--hp-text)]">
              Regional Support Services — {directory.countryName}
            </h2>
            <p className="mt-1 text-xs text-[var(--hp-muted)]">
              Local emergency number:{' '}
              <span className="font-mono-nums font-semibold text-[var(--hp-text)]">
                {directory.emergencyNumber}
              </span>
            </p>
          </div>
          <div className="w-full sm:w-72">
            <CustomSelect
              label="Wrong region? Select your country"
              value={countryCode}
              options={countryOptions}
              onChange={(val) => void handleCountryChange(val)}
            />
          </div>
        </div>

        {statusMessage && (
          <p className="mt-3 text-xs text-emerald-400">{statusMessage}</p>
        )}

        <div className="mt-4 divide-y divide-[var(--hp-border)]">
          {directory.resources.map((res) => (
            <div key={res.name} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div>
                <div className="text-sm font-semibold text-[var(--hp-text)]">{res.name}</div>
                <div className="text-xs text-[var(--hp-muted)]">
                  {res.scope} · {res.availability}
                </div>
              </div>
              <div className="font-mono-nums text-sm font-semibold text-[var(--hp-brand)]">
                {res.contact}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Honest Confidentiality & Boundaries */}
      <section className="mt-6 hp-panel-surface rounded-2xl border border-[var(--hp-border)] p-6">
        <h2 className="text-base font-semibold text-[var(--hp-text)]">
          Important Safety & Confidentiality Information
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--hp-muted)]">
          <li>
            HopPic community moderators review policy violations and safety reports, and are not licensed medical professionals or crisis counsellors.
          </li>
          <li>
            We never publicly identify anyone who visits the Support Centre, and support visits are never recorded as rule violations.
          </li>
          <li>
            When you submit an exploitation or severe danger report, authorized Trust & Safety reviewers inspect the report details and may escalate legally required reports where life or child safety is at immediate risk.
          </li>
        </ul>
      </section>
    </div>
  );
};
