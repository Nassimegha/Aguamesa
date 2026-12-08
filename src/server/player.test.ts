// src/server/player.test.ts — P3 (Task 2)
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { MemoryStore } from './memoryStore';
import {
  DECOR_ITEM_MAX_LENGTH,
  DECOR_MAX_ITEMS,
  addDecorItem,
  applyProfile,
  defaultPlayer,
  getPlayedToday,
  loadOrCreatePlayer,
  savePlayer,
  shownName,
} from './player';
import { checkDisplayName } from '../shared/profile';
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

describe('profile (POST /profile)', () => {
  const nassime = defaultPlayer('nassime');

  test('a valid name and look are stored, tidied (trim, single spaces)', async () => {
    const outcome = applyProfile(nassime, { displayName: '  Nassime   El  ', look: 'man' });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.equal(outcome.player.displayName, 'Nassime El');
    assert.equal(outcome.player.look, 'man');
    assert.equal(outcome.player.username, 'nassime'); // the Reddit name never changes
    const store = new MemoryStore();
    await savePlayer(store, outcome.player);
    const reloaded = await loadOrCreatePlayer(store, 'nassime');
    assert.equal(reloaded.displayName, 'Nassime El');
    assert.equal(reloaded.look, 'man');
  });

  test('accents, Arabic, digits, - and _ are welcome', () => {
    for (const name of ['Zoé', 'Hélène-Marie', 'نسيم', 'Marwa_99', 'Mo 7', 'Ñandú']) {
      const check = checkDisplayName(name);
      assert.equal(check.ok, true, name);
    }
  });

  test('too short and too long names are refused', () => {
    for (const name of ['', ' ', 'A', '  B  ', 'x'.repeat(17)]) {
      assert.equal(checkDisplayName(name).ok, false, JSON.stringify(name));
    }
    assert.equal(checkDisplayName('Ab').ok, true);
    assert.equal(checkDisplayName('x'.repeat(16)).ok, true);
    assert.equal(checkDisplayName('ساره').ok, true); // 4 letters, counted as the player sees them
  });

  test('forbidden characters and HTML are refused', () => {
    for (const name of ['<b>Nas</b>', 'Nas"ime', "O'Neil", 'nas@reddit', 'emoji😀', 'a.b', '---', '__', 42, null]) {
      assert.equal(checkDisplayName(name).ok, false, JSON.stringify(name));
    }
  });

  test('insults are refused with a clear message, ordinary names pass', () => {
    for (const name of ['fuck you', 'F_U_C_K', 'salope', 'Qahba', 'zamel 9', 'pute', 'قحبة']) {
      const check = checkDisplayName(name);
      assert.equal(check.ok, false, name);
      if (!check.ok) assert.equal(check.error, 'Please pick another name');
    }
    for (const name of ['Dickens', 'Monique', 'Computer', 'Nik', 'Scunthorpe Sam', 'نيكول']) {
      assert.equal(checkDisplayName(name).ok, true, name);
    }
  });

  test('a bad look or a bad body is refused', () => {
    assert.equal(applyProfile(nassime, { displayName: 'Nassime', look: 'cat' }).ok, false);
    assert.equal(applyProfile(nassime, { displayName: 'Nassime' }).ok, false);
    assert.equal(applyProfile(nassime, undefined).ok, false);
  });

  test('an old profile without the new fields still loads (and keeps its streak)', async () => {
    const store = new MemoryStore();
    const old = { ...defaultPlayer('marwa'), streak: 9 };
    await store.set(playerKey('marwa'), JSON.stringify(old));
    const loaded = await loadOrCreatePlayer(store, 'marwa');
    assert.equal(loaded.streak, 9);
    assert.equal(loaded.displayName, undefined);
    assert.equal(loaded.look, undefined);
    assert.equal(shownName(loaded), 'marwa');
  });

  test('a broken name or look in Redis is dropped, not the whole profile', async () => {
    const store = new MemoryStore();
    await store.set(playerKey('mohamed'), JSON.stringify({ ...defaultPlayer('mohamed'), streak: 4, displayName: '<script>', look: 'robot' }));
    const loaded = await loadOrCreatePlayer(store, 'mohamed');
    assert.equal(loaded.streak, 4);
    assert.equal(loaded.displayName, undefined);
    assert.equal(loaded.look, undefined);
  });
});
