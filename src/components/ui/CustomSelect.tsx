import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  id?: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  id,
  label,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  size = 'md',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const generatedButtonId = useId();
  const buttonId = id || generatedButtonId;

  const selected = options.find((opt) => opt.value === value) || null;

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const heightCls = size === 'sm' ? 'min-h-[36px] px-3 text-xs' : 'min-h-[44px] px-3.5 text-sm';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <label htmlFor={buttonId} className="mb-1.5 block text-xs font-medium text-[var(--hp-muted)]">
          {label}
        </label>
      )}
      <button
        id={buttonId}
        type="button"
        role="combobox"
        aria-label={ariaLabel || label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--hp-border)] bg-[var(--hp-bg)] text-left text-[var(--hp-text)] transition-colors hover:border-[var(--hp-border-strong)] ${heightCls}`}
      >
        <span className="truncate font-medium">
          {selected ? selected.label : <span className="text-[var(--hp-muted)]">{placeholder}</span>}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--hp-muted)] transition-transform ${
            open ? 'rotate-180 text-[var(--hp-text)]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel || placeholder}
          className="absolute left-0 right-0 z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] p-1.5 shadow-2xl"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                  size === 'sm' ? 'text-xs' : 'text-sm'
                } ${
                  opt.disabled
                    ? 'cursor-not-allowed opacity-40 text-[var(--hp-muted)]'
                    : isSelected
                    ? 'bg-[var(--hp-surface-2)] font-semibold text-[var(--hp-text)]'
                    : 'text-[var(--hp-text)] hover:bg-[var(--hp-bg)]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate">{opt.label}</div>
                  {opt.description && (
                    <div className="mt-0.5 truncate text-[11px] font-normal text-[var(--hp-muted)]">
                      {opt.description}
                    </div>
                  )}
                </div>
                {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--hp-text)]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
