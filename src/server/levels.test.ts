// src/server/levels.test.ts — P3 (Task 2)
// Star thresholds come straight from each Level; no formula invented.
// Every level the client can play is known to the server, and the server
// re-scores each glass from the presses (never the client's scores).
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { CUSTOMER_ROSTER } from '../shared/customerRoster';
import type { Level } from '../shared/types';
import { idealHolds } from '../shared/pour';
import { LEVEL_CATALOG } from '../shared/levelCatalog';
import { getLevel, scoreLevel, starsForTotal } from './levels';

const levelsDir = new URL('../../levels/', import.meta.url);
const playableFiles = readdirSync(levelsDir).filter((f) => f.endsWith('.json') && !f.startsWith('test-'));

describe('levels', () => {
  test('every playable levels/*.json is in the server catalog, with identical data', () => {
    assert.equal(playableFiles.length, 60, '10 levels × 6 locations');
    for (const file of playableFiles) {
      const json: unknown = JSON.parse(readFileSync(new URL(file, levelsDir), 'utf8'));
      const id = file.slice(0, -'.json'.length);
      assert.deepEqual(getLevel(id), json, `${id}: catalog drifted from levels/${file} — run npm run levels`);
    }
    assert.equal(LEVEL_CATALOG.length, playableFiles.length);
  });

  test('stars follow the level thresholds exactly', () => {
    const level: Level = {
      id: 'cafe-01',
      location: 'cafe',
      glasses: [],
      stars: [200, 300, 400],
    };
    assert.equal(starsForTotal(level, 0), 0);
    assert.equal(starsForTotal(level, 199), 0);
    assert.equal(starsForTotal(level, 200), 1);
    assert.equal(starsForTotal(level, 299), 1);
    assert.equal(starsForTotal(level, 300), 2);
    assert.equal(starsForTotal(level, 400), 3);
    assert.equal(starsForTotal(level, 999), 3);
  });

  test('perfect presses earn 3 stars on every level (layered glasses included)', () => {
    for (const level of LEVEL_CATALOG) {
      const scored = scoreLevel(level, level.glasses.map((g) => idealHolds(g)));
      assert.equal(scored.ok, true, level.id);
      if (!scored.ok) continue;
      assert.ok(scored.scores.every((s) => s === 100), `${level.id}: ${scored.scores.join(',')}`);
      assert.equal(starsForTotal(level, scored.scores.reduce((a, b) => a + b, 0)), 3, level.id);
    }
  });

  test('malformed presses are rejected', () => {
    const level = getLevel('cafe-01');
    assert.ok(level);
    for (const holds of [undefined, [], [[500]], level.glasses.map(() => [-1]), level.glasses.map(() => [1, 2, 3, 4])]) {
      assert.equal(scoreLevel(level, holds).ok, false, JSON.stringify(holds));
    }
  });

  test('catalog consistency: unique ids, location prefixes, star bounds, known customers', () => {
    const ids = LEVEL_CATALOG.map((level) => level.id);
    assert.equal(ids.length, 60);
    assert.equal(new Set(ids).size, ids.length, 'duplicate level id');
    const roster = new Set(CUSTOMER_ROSTER.map((c) => c.id));
    for (const level of LEVEL_CATALOG) {
      assert.ok(level.id.startsWith(`${level.location}-`), level.id);
      assert.ok(level.glasses.length >= 1 && level.glasses.length <= 7, level.id);
      const [one, two, three] = level.stars;
      assert.ok(one <= two && two <= three, `${level.id}: stars not ascending`);
      assert.ok(one >= 0 && three <= 100 * level.glasses.length, `${level.id}: 3 stars unreachable`);
      for (const glass of level.glasses) {
        assert.ok(roster.has(glass.customer), `${level.id}: unknown customer ${glass.customer}`);
      }
    }
  });
});
