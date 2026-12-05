// Bar-level decor: server level → decor tier, and every tier has a name in every location.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { DECOR_TIER_NAMES, MAX_DECOR_TIER, decorTierFor, levelForTier } from './location.ts';

test('decor tiers grow with the server level and never go past the max', () => {
  assert.equal(decorTierFor(1), 1);
  assert.equal(decorTierFor(2), 2);
  assert.equal(decorTierFor(4), 3);
  assert.equal(decorTierFor(7), 4);
  assert.equal(decorTierFor(12), 5);
  assert.equal(decorTierFor(99), MAX_DECOR_TIER);
  let prev = 1;
  for (let lv = 1; lv <= 40; lv++) {
    const t = decorTierFor(lv);
    assert.ok(t >= prev && t <= MAX_DECOR_TIER, `level ${lv}`);
    prev = t;
  }
});

test('levelForTier is the exact unlock level of each tier', () => {
  for (let t = 2; t <= MAX_DECOR_TIER; t++) {
    assert.equal(decorTierFor(levelForTier(t)), t);
    assert.equal(decorTierFor(levelForTier(t) - 1), t - 1);
  }
});

test('every location names its four decor tiers', () => {
  for (const [loc, names] of Object.entries(DECOR_TIER_NAMES)) {
    assert.equal(names.length, MAX_DECOR_TIER - 1, loc);
    assert.ok(names.every((n) => n.length > 0), loc);
  }
});
