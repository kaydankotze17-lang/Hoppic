/**
 * @file src/components/ChatMarkdown.tsx
 * @description Safe React JSX renderer for HopPic chat Markdown (zero raw HTML injection).
 * Supports headings, bold/italic/underline/strikethrough, spoilers, inline code,
 * copyable fenced code blocks, blockquotes, lists, links, @mentions, and #channels.
 */

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  parseChatMarkdown,
  type BlockNode,
  type InlineNode,
} from '../shared/markdown';

interface ChatMarkdownProps {
  text: string;
  isSentByMe?: boolean;
  onMentionClick?: (username: string) => void;
  onChannelClick?: (channelName: string) => void;
  className?: string;
}

const SpoilerChip: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((v) => !v);
      }}
      title={revealed ? 'Hide spoiler' : 'Tap to reveal spoiler'}
      className={`inline rounded px-1 py-0.5 text-left transition ${
        revealed
          ? 'bg-white/15 text-inherit'
          : 'bg-slate-900/90 text-transparent select-none hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  );
};

const CodeBlockView: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="my-1.5 w-full overflow-hidden rounded-xl border border-white/12 bg-[#070b14] text-left"
    >
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0d1424] px-3 py-1.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-300/90">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const ChatMarkdown: React.FC<ChatMarkdownProps> = ({
  text,
  isSentByMe = false,
  onMentionClick,
  onChannelClick,
  className = '',
}) => {
  const blocks = parseChatMarkdown(text);
  if (blocks.length === 0) return null;

  const renderInline = (nodes: InlineNode[], keyPrefix: string): React.ReactNode[] =>
    nodes.map((node, idx) => {
      const key = `${keyPrefix}_${idx}`;
      switch (node.type) {
        case 'text':
          return <React.Fragment key={key}>{node.value}</React.Fragment>;
        case 'bold':
          return <strong key={key} className="font-bold">{renderInline(node.children, key)}</strong>;
        case 'italic':
          return <em key={key} className="italic">{renderInline(node.children, key)}</em>;
        case 'bold_italic':
          return (
            <strong key={key} className="font-bold italic">
              {renderInline(node.children, key)}
            </strong>
          );
        case 'underline':
          return <span key={key} className="underline underline-offset-2">{renderInline(node.children, key)}</span>;
        case 'strike':
          return <s key={key} className="opacity-75">{renderInline(node.children, key)}</s>;
        case 'spoiler':
          return <SpoilerChip key={key}>{renderInline(node.children, key)}</SpoilerChip>;
        case 'code':
          return (
            <code
              key={key}
              className={`rounded px-1.5 py-0.5 font-mono text-[0.88em] ${
                isSentByMe ? 'bg-black/25 text-sky-50' : 'bg-[#070b14] text-sky-300'
              }`}
            >
              {node.value}
            </code>
          );
        case 'mention': {
          const isMassPing = node.kind === 'everyone' || node.kind === 'here';
          return (
            <button
              key={key}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isMassPing) onMentionClick?.(node.value);
              }}
              className={`inline rounded px-1 font-semibold transition ${
                isMassPing
                  ? 'bg-amber-400/25 text-amber-200'
                  : isSentByMe
                  ? 'bg-white/20 text-white hover:bg-white/30'
                  : 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30'
              }`}
            >
              @{node.value}
            </button>
          );
        }
        case 'channel':
          return (
            <button
              key={key}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChannelClick?.(node.value);
              }}
              className={`inline rounded px-1 font-semibold transition ${
                isSentByMe
                  ? 'bg-white/20 text-white hover:bg-white/30'
                  : 'bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30'
              }`}
            >
              #{node.value}
            </button>
          );
        case 'link':
          return (
            <a
              key={key}
              href={node.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`underline underline-offset-2 break-all ${
                isSentByMe ? 'text-white' : 'text-sky-400 hover:text-sky-300'
              }`}
            >
              {node.label}
            </a>
          );
        default:
          return null;
      }
    });

  const renderBlock = (block: BlockNode, idx: number) => {
    const key = `blk_${idx}`;
    switch (block.type) {
      case 'heading': {
        if (block.level === 1) {
          return (
            <h1 key={key} className="my-0.5 text-lg font-extrabold leading-tight tracking-tight">
              {renderInline(block.children, key)}
            </h1>
          );
        }
        if (block.level === 2) {
          return (
            <h2 key={key} className="my-0.5 text-base font-bold leading-snug">
              {renderInline(block.children, key)}
            </h2>
          );
        }
        return (
          <h3 key={key} className="my-0.5 text-sm font-bold leading-snug opacity-95">
            {renderInline(block.children, key)}
          </h3>
        );
      }
      case 'code_block':
        return <CodeBlockView key={key} lang={block.lang} code={block.code} />;
      case 'blockquote':
        return (
          <blockquote
            key={key}
            className={`my-1 rounded-r-lg px-3 py-1.5 text-[0.95em] italic ${
              isSentByMe ? 'bg-black/20 text-white/95' : 'bg-white/[0.06] text-slate-200'
            }`}
          >
            {renderInline(block.children, key)}
          </blockquote>
        );
      case 'list':
        return block.ordered ? (
          <ol key={key} className="my-1 ml-4 list-decimal space-y-0.5">
            {block.items.map((item, li) => (
              <li key={`${key}_li_${li}`}>{renderInline(item, `${key}_li_${li}`)}</li>
            ))}
          </ol>
        ) : (
          <ul key={key} className="my-1 ml-4 list-disc space-y-0.5">
            {block.items.map((item, li) => (
              <li key={`${key}_li_${li}`}>{renderInline(item, `${key}_li_${li}`)}</li>
            ))}
          </ul>
        );
      case 'hr':
        return <hr key={key} className="my-2 border-white/15" />;
      case 'paragraph':
      default:
        return (
          <p key={key} className="whitespace-pre-wrap break-words leading-relaxed">
            {renderInline(block.children, key)}
          </p>
        );
    }
  };

  return <div className={`space-y-1 text-sm ${className}`}>{blocks.map(renderBlock)}</div>;
};
