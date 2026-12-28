import React, { useState } from 'react';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_PROMPTS = [
  'How do I unlock HopPic LIVE?',
  'How do I earn HopCoins & invite friends?',
  'How do Community bots and giveaways work?',
  'How do I turn on Studio Voice mic enhancer?',
];

export function SupportAiPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hey! I am HopPic Support AI. Ask me anything about features, HopCoins, LIVE requirements, Communities, bots, Studio Voice, or privacy settings.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: clean }]);
    setInput('');
    setBusy(true);
    try {
      const res = await apiRequest<{ reply: string }>('/api/support-ai', {
        method: 'POST',
        body: JSON.stringify({ prompt: clean }),
      });
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: res.reply },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: 'I could not reach HopPic Support right now. Please try again in a moment.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--hp-border)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--hp-accent)]/15 text-[var(--hp-accent)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[var(--hp-text)]">HopPic Support AI</p>
            <p className="text-[11px] text-[var(--hp-text-muted)]">Instant help for your account & features</p>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                m.role === 'user'
                  ? 'bg-[var(--hp-accent)] text-white'
                  : 'bg-[var(--hp-bg)] text-[var(--hp-accent)] border border-[var(--hp-border)]'
              }`}
            >
              {m.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
            </div>
            <div
              className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[var(--hp-accent)] text-white'
                  : 'border border-[var(--hp-border)] bg-[var(--hp-bg)] text-[var(--hp-text)]'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-[var(--hp-text-muted)]">
            <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--hp-accent)]" />
            Thinking…
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 border-t border-[var(--hp-border)] px-3 py-2">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void ask(p)}
            className="rounded-full border border-[var(--hp-border)] bg-[var(--hp-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--hp-text-muted)] transition hover:border-[var(--hp-accent)] hover:text-[var(--hp-text)]"
          >
            {p}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex items-center gap-2 border-t border-[var(--hp-border)] p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Support AI a question…"
          className="flex-1 rounded-full border border-[var(--hp-border)] bg-[var(--hp-bg)] px-4 py-2 text-xs text-[var(--hp-text)] outline-none focus:border-[var(--hp-accent)]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--hp-accent)] text-white transition hover:brightness-110 disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
