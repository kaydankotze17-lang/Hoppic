import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-2.5 text-left transition-colors hover:border-[var(--hp-border-strong)]"
    >
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-[var(--hp-text)]">{label}</div>
        {description && <div className="mt-0.5 text-xs text-[var(--hp-muted)]">{description}</div>}
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'border-[var(--hp-accent)] bg-[var(--hp-accent)]'
            : 'border-[var(--hp-border-strong)] bg-[var(--hp-surface-2)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
            checked ? 'translate-x-6 bg-[var(--hp-accent-text)]' : 'translate-x-1 bg-[var(--hp-text)]'
          }`}
        />
      </span>
    </button>
  );
};
