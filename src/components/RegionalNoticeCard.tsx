/**
 * @file src/components/RegionalNoticeCard.tsx
 * @description Partial regional availability banner & manual country correction trigger.
 */

import React, { useState } from 'react';
import { apiRequest } from '../lib/api';
import { COUNTRY_NAMES_MAP, REGION_FEATURE_LABELS } from '../shared/platformEngines';
import type { RegionFeatureKey } from '../shared/types';
import { CustomSelect } from './ui/CustomSelect';

export interface RegionalNoticeCardProps {
  countryCode: string;
  countryName: string;
  affectedFeature: RegionFeatureKey;
  reason: string;
  isProxyOrVpnAdvisory?: boolean;
  onOpenPolicy: () => void;
  onRegionUpdated?: (newCountryCode: string) => void;
}

export const RegionalNoticeCard: React.FC<RegionalNoticeCardProps> = ({
  countryCode,
  countryName,
  affectedFeature,
  reason,
  isProxyOrVpnAdvisory,
  onOpenPolicy,
  onRegionUpdated,
}) => {
  const [editing, setEditing] = useState(false);
  const [selectedCode, setSelectedCode] = useState(countryCode);
  const [saving, setSaving] = useState(false);

  const countryOptions = Object.entries(COUNTRY_NAMES_MAP).map(([code, name]) => ({
    value: code,
    label: `${name} (${code})`,
  }));

  const handleSaveRegion = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/region/override', {
        method: 'POST',
        body: JSON.stringify({
          countryCode: selectedCode,
          reason: 'Corrected country from regional availability notice',
        }),
      });
      setEditing(false);
      onRegionUpdated?.(selectedCode);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="hp-panel-surface rounded-2xl border border-[var(--hp-border-strong)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h3 className="text-base font-semibold text-[var(--hp-text)]">
            This feature isn’t available in your region.
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--hp-muted)]">
            Some HopPic features are restricted in your country because of local requirements. Other parts of HopPic remain available.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--hp-muted)]">
            <span>Detected region: {countryName} ({countryCode})</span>
            <span aria-hidden="true">·</span>
            <span>Affected area: {REGION_FEATURE_LABELS[affectedFeature] || affectedFeature}</span>
          </div>
          <p className="mt-1.5 text-xs text-[var(--hp-text)]">{reason}</p>
          {isProxyOrVpnAdvisory && (
            <p className="mt-1 text-xs text-[var(--hp-warn-text)]">
              Proxy or VPN network signals may affect automatic region detection. You can update your region below if detected incorrectly.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenPolicy}
            className="min-h-[44px] rounded-xl border border-[var(--hp-border-strong)] px-3.5 py-2 text-xs font-medium text-[var(--hp-text)] hover:bg-[var(--hp-surface-2)] whitespace-nowrap"
          >
            Read Policy
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-3.5 py-2 text-xs font-medium text-[var(--hp-accent-text)] hover:opacity-90 whitespace-nowrap"
          >
            Wrong Country?
          </button>
        </div>
      </div>

      {editing && (
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-[var(--hp-border)] pt-4">
          <div className="w-full sm:w-64">
            <CustomSelect
              label="Select your region"
              value={selectedCode}
              options={countryOptions}
              onChange={setSelectedCode}
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveRegion()}
            className="min-h-[44px] rounded-xl bg-[var(--hp-brand)] px-4 py-2 text-xs font-medium text-[var(--hp-accent-text)] hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Updating...' : 'Apply Region Correction'}
          </button>
        </div>
      )}
    </div>
  );
};
