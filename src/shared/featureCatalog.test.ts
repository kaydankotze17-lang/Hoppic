import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FEATURE_CATEGORIES,
  FEATURE_CATALOG_UPDATED_AT,
  PATCH_NOTES,
  PLATFORM_VERSION,
  countTotalFeatures,
  formatFeatureListJson,
  formatFeatureListMarkdown,
  formatFeatureListText,
} from './featureCatalog';

test('feature catalog contains unique categories and non-empty feature items', () => {
  assert.ok(FEATURE_CATEGORIES.length >= 6);
  const catIds = new Set<string>();
  const itemIds = new Set<string>();

  for (const cat of FEATURE_CATEGORIES) {
    assert.ok(cat.id.trim().length > 0);
    assert.ok(!catIds.has(cat.id), `Duplicate category id: ${cat.id}`);
    catIds.add(cat.id);
    assert.ok(cat.title.trim().length > 0);
    assert.ok(cat.description.trim().length > 0);
    assert.ok(cat.items.length > 0, `Category ${cat.id} should not be empty`);

    for (const item of cat.items) {
      assert.ok(item.id.trim().length > 0);
      assert.ok(!itemIds.has(item.id), `Duplicate feature id: ${item.id}`);
      itemIds.add(item.id);
      assert.ok(item.name.trim().length > 0);
      assert.ok(item.summary.trim().length > 0);
      assert.ok(['live', 'beta', 'internal'].includes(item.status));
    }
  }

  assert.equal(countTotalFeatures(), itemIds.size);
});

test('patch notes include current version and valid change types', () => {
  assert.ok(PATCH_NOTES.length >= 1);
  assert.equal(PATCH_NOTES[0].version, PLATFORM_VERSION);
  for (const note of PATCH_NOTES) {
    assert.ok(note.title.trim().length > 0);
    assert.ok(note.summary.trim().length > 0);
    assert.ok(note.releasedAt.match(/^\d{4}-\d{2}-\d{2}$/));
    assert.ok(note.changes.length > 0);
    for (const ch of note.changes) {
      assert.ok(['new', 'improved', 'fixed'].includes(ch.type));
      assert.ok(ch.text.trim().length > 0);
    }
  }
});

test('markdown exporter renders headings, counts, features, and patch notes', () => {
  const md = formatFeatureListMarkdown();
  assert.ok(md.includes(`# HopPic Feature List (v${PLATFORM_VERSION})`));
  assert.ok(md.includes(`**Updated:** ${FEATURE_CATALOG_UPDATED_AT}`));
  assert.ok(md.includes(`**Total Features:** ${countTotalFeatures()}`));
  assert.ok(md.includes('## HopPic Communities'));
  assert.ok(md.includes('## Recent Patch Notes'));
  assert.ok(md.includes(`v${PLATFORM_VERSION}`));
});

test('plain text exporter includes summary and feature bullets', () => {
  const txt = formatFeatureListText();
  assert.ok(txt.includes(`HOPPIC FEATURE LIST (v${PLATFORM_VERSION})`));
  assert.ok(txt.includes(`Features: ${countTotalFeatures()}`));
  assert.ok(txt.includes('HOPPIC COMMUNITIES'));
  assert.ok(txt.includes('RECENT PATCH NOTES'));
});

test('json exporter emits valid structured payload', () => {
  const raw = formatFeatureListJson();
  const parsed = JSON.parse(raw) as {
    platform: string;
    version: string;
    updatedAt: string;
    totalFeatures: number;
    categories: unknown[];
    patchNotes: unknown[];
  };
  assert.equal(parsed.platform, 'HopPic');
  assert.equal(parsed.version, PLATFORM_VERSION);
  assert.equal(parsed.updatedAt, FEATURE_CATALOG_UPDATED_AT);
  assert.equal(parsed.totalFeatures, countTotalFeatures());
  assert.equal(parsed.categories.length, FEATURE_CATEGORIES.length);
  assert.equal(parsed.patchNotes.length, PATCH_NOTES.length);
});
