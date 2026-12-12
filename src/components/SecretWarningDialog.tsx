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
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-warning-title"
    >
      <div className="w-full max-w-md rounded-xl border border-amber-500/40 bg-[var(--hp-surface)] p-6 text-[var(--hp-text)] shadow-2xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 shrink-0 text-[var(--hp-warn-text)]" />
          <div>
            <h3 id="secret-warning-title" className="text-base font-semibold">
              Secret Send Warning
            </h3>
            <p className="mt-1 text-sm text-[var(--hp-muted)] leading-relaxed">
              Your text looks like it contains a private API key, token, or credential. HopPic never logs or displays the full secret.
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] p-3 text-xs">
          {findings.map((f, idx) => (
            <li key={`${f.label}-${idx}`} className="flex items-center justify-between gap-2">
              <span className="text-[var(--hp-text)]">{f.label}</span>
              <code className="font-mono-nums text-[var(--hp-warn-text)]">{f.redactedPreview}</code>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onSendAnyway}
            className="min-h-[44px] rounded-lg border border-[var(--hp-border-strong)] px-4 text-sm font-medium text-[var(--hp-muted)] hover:bg-[var(--hp-surface-2)] hover:text-[var(--hp-text)]"
          >
            Send Anyway
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[44px] rounded-lg bg-[var(--hp-accent)] px-4 text-sm font-semibold text-[var(--hp-accent-text)]"
          >
            Edit &amp; Remove Secret
          </button>
        </div>
      </div>
    </div>
  );
};
