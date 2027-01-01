/**
 * @file src/shared/markdown.ts
 * @description Pure, XSS-safe Markdown AST parser for HopPic chat messages (DMs & Communities).
 * Never emits HTML strings — React renders every node explicitly via safe JSX bindings.
 */

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: InlineNode[] }
  | { type: 'italic'; children: InlineNode[] }
  | { type: 'bold_italic'; children: InlineNode[] }
  | { type: 'underline'; children: InlineNode[] }
  | { type: 'strike'; children: InlineNode[] }
  | { type: 'spoiler'; children: InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'mention'; value: string; kind: 'user' | 'everyone' | 'here' | 'role' }
  | { type: 'channel'; value: string }
  | { type: 'link'; url: string; label: string };

export type BlockNode =
  | { type: 'heading'; level: 1 | 2 | 3; children: InlineNode[] }
  | { type: 'code_block'; lang: string; code: string }
  | { type: 'blockquote'; children: InlineNode[] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'hr' }
  | { type: 'paragraph'; children: InlineNode[] };

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Tokenize inline Markdown formatting safely with bounded recursion depth.
 */
export function parseInlineMarkdown(input: string, depth = 0): InlineNode[] {
  if (!input) return [];
  if (depth > 4) return [{ type: 'text', value: input }];

  const nodes: InlineNode[] = [];
  let buffer = '';

  const flush = () => {
    if (buffer) {
      nodes.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  let i = 0;
  while (i < input.length) {
    // Inline code `...`
    if (input[i] === '`') {
      const end = input.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        nodes.push({ type: 'code', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Markdown link [label](https://...)
    if (input[i] === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === '(') {
        const closeParen = input.indexOf(')', closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          const label = input.slice(i + 1, closeBracket);
          const url = input.slice(closeBracket + 2, closeParen).trim();
          if (isSafeHttpUrl(url)) {
            flush();
            nodes.push({ type: 'link', url, label: label || url });
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // Paired delimiters (ordered longest first)
    const patterns: Array<{
      marker: string;
      type: 'bold_italic' | 'bold' | 'underline' | 'strike' | 'spoiler' | 'italic';
    }> = [
      { marker: '***', type: 'bold_italic' },
      { marker: '**', type: 'bold' },
      { marker: '__', type: 'underline' },
      { marker: '~~', type: 'strike' },
      { marker: '||', type: 'spoiler' },
      { marker: '*', type: 'italic' },
    ];

    let matchedDelimiter = false;
    for (const pat of patterns) {
      if (input.startsWith(pat.marker, i)) {
        const closeIdx = input.indexOf(pat.marker, i + pat.marker.length);
        if (closeIdx > i + pat.marker.length) {
          const inner = input.slice(i + pat.marker.length, closeIdx);
          if (inner.trim().length > 0 && !inner.startsWith(' ')) {
            flush();
            nodes.push({
              type: pat.type,
              children: parseInlineMarkdown(inner, depth + 1),
            });
            i = closeIdx + pat.marker.length;
            matchedDelimiter = true;
            break;
          }
        }
      }
    }
    if (matchedDelimiter) continue;

    // Bare URL https://... or http://...
    if (
      (input.startsWith('https://', i) || input.startsWith('http://', i)) &&
      (i === 0 || /[\s(]/.test(input[i - 1]))
    ) {
      const rest = input.slice(i);
      const match = rest.match(/^https?:\/\/[^\s<>)"]+/);
      if (match && isSafeHttpUrl(match[0])) {
        const cleaned = match[0].replace(/[.,!?;:]+$/, '');
        flush();
        nodes.push({ type: 'link', url: cleaned, label: cleaned });
        i += cleaned.length;
        continue;
      }
    }

    // @mentions (@username, @everyone, @here)
    if (input[i] === '@' && (i === 0 || /[\s(]/.test(input[i - 1]))) {
      const rest = input.slice(i + 1);
      const match = rest.match(/^([A-Za-z0-9_.-]{2,32})/);
      if (match) {
        const token = match[1];
        const lower = token.toLowerCase();
        flush();
        nodes.push({
          type: 'mention',
          value: token,
          kind: lower === 'everyone' ? 'everyone' : lower === 'here' ? 'here' : 'user',
        });
        i += 1 + token.length;
        continue;
      }
    }

    // #channel reference (avoid matching headings at start of line since block parser handles those)
    if (input[i] === '#' && (i === 0 || /[\s(]/.test(input[i - 1]))) {
      const rest = input.slice(i + 1);
      const match = rest.match(/^([a-z0-9][a-z0-9-]{1,31})/i);
      if (match) {
        flush();
        nodes.push({ type: 'channel', value: match[1] });
        i += 1 + match[1].length;
        continue;
      }
    }

    buffer += input[i];
    i += 1;
  }

  flush();
  return nodes;
}

/**
 * Parse a chat message string into safe block AST nodes supporting:
 * fenced code blocks (```lang\n...\n```), headings (#, ##, ###), blockquotes (>),
 * bullet & numbered lists, horizontal rules (---), and paragraphs.
 */
export function parseChatMarkdown(source: string): BlockNode[] {
  const normalized = (source || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return [];

  const lines = normalized.split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block ```lang
    const fenceMatch = line.match(/^```([A-Za-z0-9_+-]{0,20})\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
      blocks.push({ type: 'code_block', lang, code: codeLines.join('\n') });
      continue;
    }

    // Skip blank separator lines
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        type: 'heading',
        level,
        children: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote (> ...)
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        children: parseInlineMarkdown(quoteLines.join('\n')),
      });
      continue;
    }

    // Unordered list (- item or * item)
    if (/^[-*]\s+/.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(parseInlineMarkdown(lines[i].replace(/^[-*]\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list (1. item)
    if (/^\d+\.\s+/.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(parseInlineMarkdown(lines[i].replace(/^\d+\.\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (gather contiguous normal lines)
    const paraLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i]) &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i]) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push({
      type: 'paragraph',
      children: parseInlineMarkdown(paraLines.join('\n')),
    });
  }

  return blocks;
}

/**
 * Extract unique @mentions from a message body (excluding fenced code blocks).
 */
export function extractMentions(source: string): string[] {
  const withoutCode = (source || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
  const found = new Set<string>();
  const re = /(?:^|[\s(])@([A-Za-z0-9_.-]{2,32})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(withoutCode)) !== null) {
    found.add(m[1].toLowerCase());
  }
  return Array.from(found);
}
