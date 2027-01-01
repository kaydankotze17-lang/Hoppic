import test from 'node:test';
import assert from 'node:assert/strict';
import { extractMentions, parseChatMarkdown, parseInlineMarkdown } from './markdown';

test('parseChatMarkdown parses headings, fenced code blocks, blockquotes, lists, and paragraphs', () => {
  const sample = [
    '# hi',
    '',
    'This is *hi* and **bold** and ||secret||',
    '',
    '```py',
    'print("hello")',
    '```',
    '',
    '> quoted line',
    '',
    '- first',
    '- second',
  ].join('\n');

  const blocks = parseChatMarkdown(sample);
  assert.equal(blocks[0]?.type, 'heading');
  if (blocks[0]?.type === 'heading') {
    assert.equal(blocks[0].level, 1);
    assert.deepEqual(blocks[0].children, [{ type: 'text', value: 'hi' }]);
  }

  assert.equal(blocks[1]?.type, 'paragraph');
  if (blocks[1]?.type === 'paragraph') {
    assert.ok(blocks[1].children.some((n) => n.type === 'italic'));
    assert.ok(blocks[1].children.some((n) => n.type === 'bold'));
    assert.ok(blocks[1].children.some((n) => n.type === 'spoiler'));
  }

  assert.equal(blocks[2]?.type, 'code_block');
  if (blocks[2]?.type === 'code_block') {
    assert.equal(blocks[2].lang, 'py');
    assert.equal(blocks[2].code, 'print("hello")');
  }

  assert.equal(blocks[3]?.type, 'blockquote');
  assert.equal(blocks[4]?.type, 'list');
});

test('parseInlineMarkdown safely rejects javascript: links and parses @mentions & #channels', () => {
  const nodes = parseInlineMarkdown('Hey @everyone check #general and [bad](javascript:alert(1)) and [ok](https://hoppic.app)');
  assert.ok(nodes.some((n) => n.type === 'mention' && n.kind === 'everyone' && n.value === 'everyone'));
  assert.ok(nodes.some((n) => n.type === 'channel' && n.value === 'general'));
  assert.ok(!nodes.some((n) => n.type === 'link' && n.url.startsWith('javascript:')));
  assert.ok(nodes.some((n) => n.type === 'link' && n.url === 'https://hoppic.app'));
});

test('extractMentions ignores code blocks and deduplicates mentions', () => {
  const mentions = extractMentions('Ping @Kaydan and @everyone not ```py\n@ignored\n``` or `@also_ignored`');
  assert.deepEqual(mentions.sort(), ['everyone', 'kaydan']);
});
