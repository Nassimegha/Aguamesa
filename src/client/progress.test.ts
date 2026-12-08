// Player mode: places open with 15★ in the previous place. Judge mode: everything is open.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { newlyUnlocked, nextLevelToPlay, starsIn, STARS_TO_UNLOCK, unlockedPlaces, unlockNeed } from './progress.ts';

/** `total` stars in a place, spread over its levels (3 max each). */
function starsAt(place: string, total: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 1; i <= 10 && total > 0; i++) {
    const n = Math.min(3, total);
    out[`${place}-${String(i).padStart(2, '0')}`] = n;
    total -= n;
  }
  return out;
}

test('a new player starts with the Midnight Café only', () => {
  assert.deepEqual(unlockedPlaces({}, 'player'), ['cafe']);
});

test('14★ at the café keeps the Beach Bar locked, 15★ opens it', () => {
  assert.equal(STARS_TO_UNLOCK, 15);
  assert.deepEqual(unlockedPlaces(starsAt('cafe', 14), 'player'), ['cafe']);
  assert.deepEqual(unlockedPlaces(starsAt('cafe', 15), 'player'), ['cafe', 'beach']);
});

test('15★ in the Beach Bar opens the Mountain Chalet (and only with the café done too)', () => {
  const both = { ...starsAt('cafe', 15), ...starsAt('beach', 15) };
  assert.deepEqual(unlockedPlaces(both, 'player'), ['cafe', 'beach', 'chalet']);
  // beach stars alone do not skip the café's key
  assert.deepEqual(unlockedPlaces(starsAt('beach', 30), 'player'), ['cafe']);
});

test('judge mode opens all 6 places, whatever the stars', () => {
  assert.deepEqual(unlockedPlaces({}, 'judge'), ['cafe', 'beach', 'chalet', 'fair', 'pirate', 'castle']);
});

test('stars per place: only that place, 3 max per level; the lock label numbers', () => {
  assert.equal(starsIn({ 'cafe-01': 3, 'cafe-02': 9, 'beach-01': 2, 'test-01': 3 }, 'cafe'), 6);
  assert.deepEqual(unlockNeed(starsAt('cafe', 7), 'beach'), { prev: 'cafe', have: 7 });
  assert.deepEqual(unlockNeed(starsAt('cafe', 22), 'beach'), { prev: 'cafe', have: 15 });
  assert.equal(unlockNeed({}, 'cafe'), null);
});

test('next level to play: no stars → level 1; 1-3 cleared → level 4; all 10 → null (free round)', () => {
  assert.equal(nextLevelToPlay('cafe', {}), 'cafe-01');
  assert.equal(nextLevelToPlay('cafe', { 'cafe-01': 3, 'cafe-02': 1, 'cafe-03': 2 }), 'cafe-04');
  const all = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`cafe-${String(i + 1).padStart(2, '0')}`, 1]));
  assert.equal(nextLevelToPlay('cafe', all), null);
  // 0★ on a played level means it is still the one to play; other places' stars don't count
  assert.equal(nextLevelToPlay('beach', { 'beach-01': 0, 'cafe-01': 3 }), 'beach-01');
});

test('crossing 15★ is reported once, to celebrate', () => {
  assert.deepEqual(newlyUnlocked(starsAt('cafe', 13), starsAt('cafe', 16), 'player'), ['beach']);
  assert.deepEqual(newlyUnlocked(starsAt('cafe', 16), starsAt('cafe', 18), 'player'), []);
  assert.deepEqual(newlyUnlocked({}, {}, 'judge'), []);
});
