import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CALL_THEMES, getCallThemeById } from './callThemes';

describe('callThemes', () => {
  it('provides 6 unique HopPic call screen themes', () => {
    assert.equal(CALL_THEMES.length, 6);
    const ids = new Set(CALL_THEMES.map((t) => t.id));
    assert.equal(ids.size, CALL_THEMES.length);
  });

  it('defaults unknown ids to hoppic_signature', () => {
    assert.equal(getCallThemeById('does-not-exist').id, 'hoppic_signature');
    assert.equal(getCallThemeById(null).id, 'hoppic_signature');
  });

  it('uses HopPic app CSS variables on the default signature theme', () => {
    const sig = getCallThemeById('hoppic_signature');
    assert.equal(sig.usesAppVars, true);
    assert.match(sig.background, /--hp-/);
  });
});
