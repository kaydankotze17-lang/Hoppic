import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FACE_FILTERS, getFaceFilterById, getFaceFiltersByCategory } from './faceFilters';

describe('faceFilters', () => {
  it('contains 20+ unique filters spanning funny, ar, fx, and color', () => {
    assert.ok(FACE_FILTERS.length >= 20);
    const ids = new Set(FACE_FILTERS.map((f) => f.id));
    assert.equal(ids.size, FACE_FILTERS.length);
    assert.ok(getFaceFiltersByCategory('funny').length >= 5);
    assert.ok(getFaceFiltersByCategory('ar').length >= 6);
    assert.ok(getFaceFiltersByCategory('fx').length >= 4);
  });

  it('falls back to original when filter id is unknown', () => {
    assert.equal(getFaceFilterById('unknown').id, 'none');
    assert.equal(getFaceFilterById(null).id, 'none');
  });
});
