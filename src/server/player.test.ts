// src/server/player.test.ts — P3 (Task 2)
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { MemoryStore } from './memoryStore';
import {
  DECOR_ITEM_MAX_LENGTH,
  DECOR_MAX_ITEMS,
  addDecorItem,
  defaultPlayer,
  getPlayedToday,
  loadOrCreatePlayer,
  savePlayer,
} from './player';
import { playerKey, poursKey } from './redis';

describe('player', () => {
  test('first sight creates and stores a default profile', async () => {
    const store = new MemoryStore();
    const player = await loadOrCreatePlayer(store, 'nassime');
    assert.equal(player.username, 'nassime');
    assert.equal(player.streak, 0);
    assert.equal(player.lastPlayedDayId, null);
    const again = await loadOrCreatePlayer(store, 'nassime');
    assert.deepEqual(again, player);
  });

  test('a corrupt profile resets to defaults instead of crashing', async () => {
    const store = new MemoryStore();
    await store.set(playerKey('nassime'), 'garbage{{{');
    const player = await loadOrCreatePlayer(store, 'nassime');
    assert.equal(player.username, 'nassime');
    assert.equal(player.streak, 0);
  });

  test('savePlayer round-trips profile changes', async () => {
    const store = new MemoryStore();
    const player = await loadOrCreatePlayer(store, 'marwa');
    await savePlayer(store, { ...player, tips: 42 });
    const reloaded = await loadOrCreatePlayer(store, 'marwa');
    assert.equal(reloaded.tips, 42);
  });

  test('playedToday flags follow the recorded pours and the glass count', async () => {
    const store = new MemoryStore();
    await store.hSet(poursKey('2026-11-24', 'mohamed'), { '0': '{}', '3': '{}' });
    assert.deepEqual(await getPlayedToday(store, '2026-11-24', 'mohamed', 5), [
      true,
      false,
      false,
      true,
      false,
    ]);
    assert.equal((await getPlayedToday(store, '2026-11-24', 'mohamed', 7)).length, 7);
  });

  test('addDecorItem appends once, ignores duplicates', () => {
    const player = defaultPlayer('nassime');
    const first = addDecorItem(player, 'lamp_warm');
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.added, true);
    assert.deepEqual(first.player.decor, ['lamp_warm']);
    const dup = addDecorItem(first.player, 'lamp_warm');
    assert.equal(dup.ok, true);
    if (!dup.ok) return;
    assert.equal(dup.added, false);
    assert.deepEqual(dup.player.decor, ['lamp_warm']);
  });

  test('addDecorItem rejects junk ids and caps the list', () => {
    const player = defaultPlayer('nassime');
    for (const item of [undefined, 42, '', '   ', 'x'.repeat(DECOR_ITEM_MAX_LENGTH + 1)]) {
      assert.equal(addDecorItem(player, item).ok, false, JSON.stringify(item));
    }
    assert.equal(addDecorItem(player, 'x'.repeat(DECOR_ITEM_MAX_LENGTH)).ok, true);
    const full = {
      ...player,
      decor: Array.from({ length: DECOR_MAX_ITEMS }, (_, i) => `item-${i}`),
    };
    assert.equal(addDecorItem(full, 'one-more').ok, false);
  });
});
