import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMutualFriendIds,
  findDirectThreadBetween,
  isUserRecentlyOnline,
  shouldGroupMessages,
} from './messaging';
import type { DirectMessageRecord, DirectThreadRecord } from './types';

describe('Mutual Friends & Messaging Pure Logic', () => {
  it('returns only strictly mutual follow relationships (A->B and B->A)', () => {
    const follows = [
      { followerId: 'me', followingId: 'mutual1' },
      { followerId: 'mutual1', followingId: 'me' },
      { followerId: 'me', followingId: 'oneway_out' },
      { followerId: 'oneway_in', followingId: 'me' },
      { followerId: 'other1', followingId: 'other2' },
    ];
    assert.deepEqual(computeMutualFriendIds(follows, 'me'), ['mutual1']);
  });

  it('determines real presence strictly from 5-minute activity window', () => {
    const now = Date.UTC(2026, 11, 17, 12, 0, 0);
    assert.equal(isUserRecentlyOnline(new Date(now - 2 * 60_000).toISOString(), now), true);
    assert.equal(isUserRecentlyOnline(new Date(now - 9 * 60_000).toISOString(), now), false);
    assert.equal(isUserRecentlyOnline(null, now), false);
  });

  it('finds existing 1:1 conversation regardless of participant order', () => {
    const threads: DirectThreadRecord[] = [
      {
        id: 'thr_1',
        title: '@bob',
        participantIds: ['bob', 'alice'],
        isTrustSafetySystem: false,
        isMessageRequest: false,
        unreadCount: 0,
        lastMessagePreview: 'hi',
        updatedAt: '2026-12-17T00:00:00Z',
      },
    ];
    assert.equal(findDirectThreadBetween(threads, 'alice', 'bob')?.id, 'thr_1');
    assert.equal(findDirectThreadBetween(threads, 'alice', 'charlie'), undefined);
  });

  it('groups consecutive messages from same sender within 4 minutes on the same day', () => {
    const base: DirectMessageRecord = {
      id: 'm1',
      threadId: 't1',
      senderId: 'u1',
      senderName: 'Alice',
      senderUsername: 'alice',
      isSystemTrustSafety: false,
      body: 'Hey',
      replyToId: null,
      reactions: {},
      editedAt: null,
      createdAt: '2026-12-17T10:00:00.000Z',
    };
    const nextSoon: DirectMessageRecord = {
      ...base,
      id: 'm2',
      createdAt: '2026-12-17T10:02:00.000Z',
    };
    const nextDifferentUser: DirectMessageRecord = {
      ...nextSoon,
      id: 'm3',
      senderId: 'u2',
    };
    const nextLate: DirectMessageRecord = {
      ...base,
      id: 'm4',
      createdAt: '2026-12-17T10:12:00.000Z',
    };
    assert.equal(shouldGroupMessages(base, nextSoon), true);
    assert.equal(shouldGroupMessages(base, nextDifferentUser), false);
    assert.equal(shouldGroupMessages(base, nextLate), false);
  });
});
