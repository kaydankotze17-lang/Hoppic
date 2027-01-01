import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterActiveLiveAnnouncement,
  isLiveAnnouncementActive,
  LIVE_ANNOUNCEMENT_MAX_AGE_MS,
} from './liveAnnouncement';

describe('liveAnnouncement expiration', () => {
  const now = Date.parse('2027-01-01T12:00:00.000Z');

  it('keeps fresh announcements within 48 hours active', () => {
    const ann = {
      id: 'ann_fresh',
      title: 'Welcome',
      message: 'New update is live.',
      createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
    };
    assert.equal(isLiveAnnouncementActive(ann, now), true);
    assert.deepEqual(filterActiveLiveAnnouncement(ann, now), ann);
  });

  it('expires announcements older than 48 hours', () => {
    const oldAnn = {
      id: 'ann_old',
      title: 'Old broadcast',
      message: 'Sent weeks ago.',
      createdAt: new Date(now - LIVE_ANNOUNCEMENT_MAX_AGE_MS - 1000).toISOString(),
    };
    assert.equal(isLiveAnnouncementActive(oldAnn, now), false);
    assert.equal(filterActiveLiveAnnouncement(oldAnn, now), null);
  });

  it('expires announcements past explicit expiresAt even if created recently', () => {
    const ann = {
      id: 'ann_exp',
      title: 'Short alert',
      message: 'Flash window ended.',
      createdAt: new Date(now - 60_000).toISOString(),
      expiresAt: new Date(now - 1_000).toISOString(),
    };
    assert.equal(isLiveAnnouncementActive(ann, now), false);
  });

  it('rejects null, empty, or invalid createdAt values', () => {
    assert.equal(isLiveAnnouncementActive(null, now), false);
    assert.equal(
      isLiveAnnouncementActive({ id: 'ann_x', title: 'Hi', message: 'There', createdAt: 'not-a-date' }, now),
      false,
    );
    assert.equal(
      isLiveAnnouncementActive({ id: 'ann_y', title: '   ', message: 'Body', createdAt: new Date(now).toISOString() }, now),
      false,
    );
    assert.equal(
      isLiveAnnouncementActive({ id: 'ann_z', title: 'Hi', message: 'Body' }, now),
      false,
    );
  });
});
