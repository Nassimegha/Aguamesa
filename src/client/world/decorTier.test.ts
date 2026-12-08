// Bar decor: in Player mode a place's decor grows with the levels cleared THERE (a new item
// every 2 levels, full bar at 8). The old server-level rule is kept and still tested.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  DECOR_TIER_NAMES,
  MAX_DECOR_TIER,
  decorTierFor,
  decorTierForLevels,
  levelForTier,
  levelsClearedIn,
  levelsForTier,
  nextDecorLine,
} from './location.ts';

test('levels cleared → decor tier: a new item every 2 levels, full bar at 8', () => {
  const table: [number, number][] = [[0, 1], [1, 1], [2, 2], [3, 2], [4, 3], [5, 3], [6, 4], [7, 4], [8, 5], [10, 5]];
  for (const [cleared, tier] of table) assert.equal(decorTierForLevels(cleared), tier, `${cleared} levels`);
});

test('the tier never passes the max and never goes down as the count grows', () => {
  let prev = 1;
  for (let n = 0; n <= 40; n++) {
    const t = decorTierForLevels(n);
    assert.ok(t >= prev && t <= MAX_DECOR_TIER, `${n} levels`);
    prev = t;
  }
  assert.equal(decorTierForLevels(-3), 1);
});

test('levelsForTier is the inverse: 0, 2, 4, 6, 8', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(levelsForTier), [0, 2, 4, 6, 8]);
  for (let t = 1; t <= MAX_DECOR_TIER; t++) {
    assert.equal(decorTierForLevels(levelsForTier(t)), t);
    if (t > 1) assert.equal(decorTierForLevels(levelsForTier(t) - 1), t - 1);
  }
});

test('cleared levels only count the given place, and need at least 1★', () => {
  const stars = { 'cafe-01': 3, 'cafe-02': 1, 'cafe-03': 0, 'beach-01': 3, 'beach-02': 2, 'castle-01': 1 };
  assert.equal(levelsClearedIn(stars, 'cafe'), 2);
  assert.equal(levelsClearedIn(stars, 'beach'), 2);
  assert.equal(levelsClearedIn(stars, 'chalet'), 0);
});

test('the next reward line names the next item, then says the bar is complete', () => {
  assert.equal(nextDecorLine('cafe', 0), '2 more levels → Fresh flowers');
  assert.equal(nextDecorLine('cafe', 5), '1 more level → The café cat');
  assert.equal(nextDecorLine('cafe', 8), 'Your bar is complete ✨');
});

test('old rule (server level → tier) still holds', () => {
  assert.equal(decorTierFor(1), 1);
  assert.equal(decorTierFor(12), 5);
  for (let t = 2; t <= MAX_DECOR_TIER; t++) assert.equal(decorTierFor(levelForTier(t)), t);
});

test('every location names its four decor tiers', () => {
  for (const [loc, names] of Object.entries(DECOR_TIER_NAMES)) {
    assert.equal(names.length, MAX_DECOR_TIER - 1, loc);
    assert.ok(names.every((n) => n.length > 0), loc);
  }
});
