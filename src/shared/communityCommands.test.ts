import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMemberPermission,
  executeSlashCommand,
} from './communityCommands';
import type { CommunityCustomRole } from './types';

test('evaluateMemberPermission lets Owners restrict voice messages per custom role', () => {
  const restrictedRole: CommunityCustomRole = {
    id: 'role_text_only',
    name: 'Text Only',
    color: '#94a3b8',
    permissions: ['send_messages', 'use_markdown'],
    position: 1,
  };
  const voiceRole: CommunityCustomRole = {
    id: 'role_voice_ok',
    name: 'Voice Verified',
    color: '#22c55e',
    permissions: ['send_messages', 'send_voice_messages'],
    position: 2,
  };

  // Owner always allowed
  assert.equal(evaluateMemberPermission('Owner', [restrictedRole], ['role_text_only'], 'send_voice_messages'), true);
  // Member with NO custom roles uses defaults (allowed)
  assert.equal(evaluateMemberPermission('Member', [restrictedRole], [], 'send_voice_messages'), true);
  // Member with Text Only role is blocked from sending voice messages
  assert.equal(evaluateMemberPermission('Member', [restrictedRole], ['role_text_only'], 'send_voice_messages'), false);
  // Member who also has Voice Verified role is allowed
  assert.equal(evaluateMemberPermission('Member', [restrictedRole, voiceRole], ['role_text_only', 'role_voice_ok'], 'send_voice_messages'), true);
});

test('executeSlashCommand handles /roll, /shrug, /code, and /poll', () => {
  assert.deepEqual(executeSlashCommand('/shrug hey'), { kind: 'text', body: 'hey ¯\\_(ツ)_/¯' });
  assert.deepEqual(executeSlashCommand('/roll 20', () => 0.5), { kind: 'text', body: '🎲 Rolled **11** (1–20)' });
  assert.deepEqual(executeSlashCommand('/code py print("hello")'), {
    kind: 'text',
    body: '```py\nprint("hello")\n```',
  });
  const poll = executeSlashCommand('/poll Best mode? | Clips | Voice | Both');
  assert.equal(poll.kind, 'poll');
  if (poll.kind === 'poll') {
    assert.equal(poll.question, 'Best mode?');
    assert.deepEqual(poll.options, ['Clips', 'Voice', 'Both']);
  }
});
