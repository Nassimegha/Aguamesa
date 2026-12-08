// Special Nights practice: the glasses follow the week's rules (same as server/fallback.ts).
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { GlassSpec } from '../../shared/types.ts';
import { buildSpecialNight, glassCountFor, tonightsKind } from './specialNights.ts';

const pool: GlassSpec[] = Array.from({ length: 12 }, (_, i) => ({
  model: 'pint',
  line: 0.7,
  flow: 1,
  twist: i % 2 ? 'foam' : 'none',
  customer: `c${i}`,
}));

test('Lights Out Friday: 5 glasses, every line hidden', () => {
  const night = buildSpecialNight('blind_friday', pool);
  assert.equal(night.length, 5);
  assert.ok(night.every((g) => g.twist === 'hidden_line'));
});

test('Rush Hour Saturday: 7 glasses (out of 700), mixed twists kept', () => {
  const night = buildSpecialNight('saturday_rush', pool);
  assert.equal(night.length, 7);
  assert.equal(glassCountFor('saturday_rush') * 100, 700);
  assert.deepEqual(night.map((g) => g.twist), pool.slice(0, 7).map((g) => g.twist));
});

test('Boss Cocktail Sunday: 5 glasses, the last one is a 3-layer cocktail', () => {
  const night = buildSpecialNight('sunday_boss', pool);
  assert.equal(night.length, 5);
  assert.equal(night[4]!.twist, 'layers3');
  assert.ok(night.slice(0, 4).every((g) => g.twist !== 'layers3'));
});

test('Regular Night: 5 glasses as dealt; the pool is never changed', () => {
  const before = JSON.stringify(pool);
  assert.equal(buildSpecialNight('regular', pool).length, 5);
  buildSpecialNight('blind_friday', pool);
  assert.equal(JSON.stringify(pool), before);
});

test('a short pool is cycled, an empty one throws; tonight maps to its card', () => {
  assert.equal(buildSpecialNight('saturday_rush', pool.slice(0, 3)).length, 7);
  assert.throws(() => buildSpecialNight('regular', []));
  assert.equal(tonightsKind(undefined), 'regular');
  assert.equal(tonightsKind('sunday_boss'), 'sunday_boss');
});
