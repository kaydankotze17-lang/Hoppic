import React, { useEffect, useState } from 'react';
import { Loader2, Search, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { GifItem } from '../shared/types';

interface GifPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectGif: (gif: GifItem) => void;
}

export const GifPickerModal: React.FC<GifPickerModalProps> = ({
  isOpen,
  onClose,
  onSelectGif,
}) => {
  const [provider, setProvider] = useState<'giphy' | 'klipy'>('giphy');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GifItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setNotice(null);
      try {
        const res = await apiRequest<{
          gifs?: GifItem[];
          items?: GifItem[];
          configured?: boolean;
          notice?: string;
          error?: string;
        }>(
          `/api/gifs/search?provider=${provider}&q=${encodeURIComponent(query.trim())}&limit=24`,
        );
        if (!cancelled) {
          const list = Array.isArray(res.gifs)
            ? res.gifs
            : Array.isArray(res.items)
            ? res.items
            : [];
          setResults(list);
          if (res.notice) setNotice(res.notice);
          else if (res.error) setNotice(res.error);
          else if (res.configured === false) {
            setNotice(
              `${provider === 'giphy' ? 'GIPHY_API_KEY' : 'KLIPY_API_KEY'} is not configured on the server yet.`,
            );
          }
        }
      } catch (err) {
        if (!cancelled) {
          setResults([]);
          setNotice(err instanceof Error ? err.message : 'Unable to fetch GIFs right now.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, provider, query]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Send a GIF"
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/75 sm:items-center sm:p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hp-glass flex max-h-[84dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[var(--hp-border-strong)] bg-[var(--hp-surface)] text-[var(--hp-text)] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--hp-cyan)]" />
            <h2 className="text-base font-bold">Send GIF</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GIF picker"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-muted)] hover:text-[var(--hp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 border-b border-[var(--hp-border)] p-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-1">
            {(
              [
                { id: 'giphy', label: 'GIPHY' },
                { id: 'klipy', label: 'Klipy' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setProvider(p.id)}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  provider === p.id
                    ? 'bg-[var(--hp-accent)] text-[var(--hp-accent-text)]'
                    : 'text-[var(--hp-muted)] hover:text-[var(--hp-text)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] px-3">
            <Search className="h-4 w-4 text-[var(--hp-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${provider === 'giphy' ? 'GIPHY' : 'Klipy'} GIFs...`}
              aria-label="Search GIFs"
              className="min-h-[40px] w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[var(--hp-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              <span>Searching {provider === 'giphy' ? 'GIPHY' : 'Klipy'}...</span>
            </div>
          ) : notice && results.length === 0 ? (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center text-xs text-[var(--hp-muted)]">
              {notice}
            </div>
          ) : results.length === 0 ? (
            <div className="rounded-xl border border-[var(--hp-border)] bg-[var(--hp-bg)] p-6 text-center text-xs text-[var(--hp-muted)]">
              No matching GIFs found. Try another keyword.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {results.map((gif) => (
                <button
                  key={`${gif.provider}-${gif.id}`}
                  type="button"
                  onClick={() => {
                    onSelectGif(gif);
                    onClose();
                  }}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-[var(--hp-border)] bg-[#060f1d] text-left hover:border-[var(--hp-cyan)]"
                >
                  <img
                    src={gif.previewUrl || gif.gifUrl}
                    alt={gif.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
