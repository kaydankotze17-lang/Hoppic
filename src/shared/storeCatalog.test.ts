import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyUniqueVideoWatchReward,
  COINS_PER_WATCH_REWARD,
  getAllStoreItems,
  getStoreCatalogSize,
  getStoreItemById,
  isFounderPrivilegeUser,
  queryStoreCatalog,
  STORE_RARITY_META,
  VIDEOS_PER_COIN_REWARD,
} from './storeCatalog.ts';

test('store catalog has 1,000+ unique items with non-cheap pricing', () => {
  const total = getStoreCatalogSize();
  assert.ok(total >= 1000, `Expected >= 1000 items, got ${total}`);
  const items = getAllStoreItems();
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.size, total, 'Every store item ID must be unique');

  for (const item of items) {
    const meta = STORE_RARITY_META[item.rarity];
    assert.ok(item.price >= 1200, `Item ${item.id} price ${item.price} should not be cheap`);
    assert.ok(item.price >= meta.minPrice && item.price <= meta.maxPrice, `Item ${item.id} price out of rarity bounds`);
    assert.equal(getStoreItemById(item.id)?.id, item.id);
  }
});

test('store catalog query supports search, category, rarity, sort, and pagination', () => {
  const page1 = queryStoreCatalog({ category: 'avatar_decor', page: 1, pageSize: 24 });
  assert.equal(page1.items.length, 24);
  assert.ok(page1.total >= 350);
  assert.ok(page1.items.every((i) => i.category === 'avatar_decor'));

  const searchRes = queryStoreCatalog({ q: 'halo', page: 1, pageSize: 24 });
  assert.ok(searchRes.total > 0);
  assert.ok(searchRes.items.every((i) => `${i.name} ${i.styleKey} ${i.description}`.toLowerCase().includes('halo')));

  const sortedDesc = queryStoreCatalog({ sort: 'price_desc', page: 1, pageSize: 12 });
  for (let i = 1; i < sortedDesc.items.length; i += 1) {
    assert.ok(sortedDesc.items[i - 1].price >= sortedDesc.items[i].price);
  }
});

test('250 unique videos award exactly 125 HopCoins', () => {
  assert.equal(VIDEOS_PER_COIN_REWARD, 250);
  assert.equal(COINS_PER_WATCH_REWARD, 125);

  let state = { hopCoins: 0, watchRewardProgress: 0, totalUniqueVideosWatched: 0 };
  for (let i = 1; i <= 249; i += 1) {
    const next = applyUniqueVideoWatchReward(state);
    assert.equal(next.coinsAwarded, 0);
    assert.equal(next.hopCoins, 0);
    assert.equal(next.watchRewardProgress, i);
    state = next;
  }

  const rewardHit = applyUniqueVideoWatchReward(state);
  assert.equal(rewardHit.coinsAwarded, 125);
  assert.equal(rewardHit.hopCoins, 125);
  assert.equal(rewardHit.watchRewardProgress, 0);
  assert.equal(rewardHit.totalUniqueVideosWatched, 250);

  const afterNext = applyUniqueVideoWatchReward(rewardHit);
  assert.equal(afterNext.coinsAwarded, 0);
  assert.equal(afterNext.hopCoins, 125);
  assert.equal(afterNext.watchRewardProgress, 1);
});

test('isFounderPrivilegeUser strictly validates role or configured founder email', () => {
  assert.equal(isFounderPrivilegeUser({ role: 'founder', email: 'a@b.com' }, 'x@y.com'), true);
  assert.equal(isFounderPrivilegeUser({ role: 'standard', email: 'founder@example.com' }, 'founder@example.com'), true);
  assert.equal(isFounderPrivilegeUser({ role: 'standard', email: 'user@example.com' }, 'founder@example.com'), false);
  assert.equal(isFounderPrivilegeUser({ role: 'administrator', email: 'admin@example.com' }, 'founder@example.com'), false);
  assert.equal(isFounderPrivilegeUser(null, 'founder@example.com'), false);
});

test('store catalog diversifies archetypes on page 1 and supports horror & christmas themes', () => {
  const decorPage1 = queryStoreCatalog({ category: 'avatar_decor', page: 1, pageSize: 20 });
  const uniqueStyles = new Set(decorPage1.items.map((i) => i.styleKey));
  assert.ok(uniqueStyles.size >= 10, `Expected high visual diversity on page 1, got ${uniqueStyles.size} distinct styles`);

  const horrorRes = queryStoreCatalog({ theme: 'horror', page: 1, pageSize: 24 });
  assert.ok(horrorRes.total > 0, 'Expected horror items in store');
  assert.ok(horrorRes.items.every((i) => i.themeTag === 'horror'));

  const christmasRes = queryStoreCatalog({ theme: 'christmas', page: 1, pageSize: 24 });
  assert.ok(christmasRes.total > 0, 'Expected christmas items in store');
  assert.ok(christmasRes.items.every((i) => i.themeTag === 'christmas'));
});

