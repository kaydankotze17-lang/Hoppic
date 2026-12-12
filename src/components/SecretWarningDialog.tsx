import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { SecretFinding } from '../shared/security';

interface SecretWarningDialogProps {
  isOpen: boolean;
  findings: SecretFinding[];
  onEdit: () => void;
  onSendAnyway: () => void;
}

export const SecretWarningDialog: React.FC<SecretWarningDialogProps> = ({
  isOpen,
  findings,
  onEdit,
  onSendAnyway,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-warning-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-400/30 bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 shrink-0 text-amber-400" />
          <div>
            <h3 id="secret-warning-title" className="font-display text-base font-semibold">
              Secret Send Warning
            </h3>
            <p className="mt-1 text-sm text-[var(--hp-muted)] leading-relaxed">
              Your text looks like it contains a private API key, token, or credential. HopPic never logs or displays the full secret.
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[var(--hp-bg)] p-3 text-xs">
          {findings.map((f, idx) => (
            <li key={`${f.label}-${idx}`} className="flex items-center justify-between gap-2">
              <span className="text-[var(--hp-text)]">{f.label}</span>
              <code className="font-mono-nums text-amber-300">{f.redactedPreview}</code>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onSendAnyway}
            className="min-h-[44px] rounded-xl border border-white/15 px-4 text-sm font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            Send Anyway
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[44px] rounded-xl bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Edit &amp; Remove Secret
          </button>
        </div>
      </div>
    </div>
  );
};
