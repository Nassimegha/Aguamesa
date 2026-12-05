// src/server/pourParity.test.ts — P3 (Task 2), extended for layered drinks.
// T2 acceptance, second half: "the same presses give the same score as in
// the client". The client scores with shared/pour.ts pourSequence(spec,
// holds); the server must record exactly that, for EVERY twist — including
// layers2/layers3, where the player presses once per line.
//
// Regression guard: the server used to score layered drinks from the summed
// holdMs as one long press, so a perfect 3-layer pour (100 on screen) was
// recorded as 5.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { DailyService, GlassSpec, Twist } from '../shared/types';
import { idealHolds, pourSequence } from '../shared/pour';
import { MemoryStore } from './memoryStore';
import { poursKey } from './redis';
import { pourGlass } from './score';

const TWISTS: Twist[] = ['none', 'layers2', 'layers3', 'foam', 'ice', 'spin', 'tilt', 'leak', 'steam', 'hidden_line'];

async function serverScore(spec: GlassSpec, holds: number[]): Promise<{ score: number; level: number; overflow: boolean }> {
  const day: DailyService = { dayId: '2026-11-24', night: 24, location: 'cafe', glasses: [spec] };
  const store = new MemoryStore();
  const holdMs = holds.reduce((a, b) => a + b, 0);
  const outcome = await pourGlass(store, day, {
    username: 'parity',
    dayId: day.dayId,
    glassIndex: 0,
    holdMs,
    ...(holds.length > 1 ? { holds } : {}),
  });
  if (!outcome.ok) throw new Error(`pour rejected: ${outcome.error}`);
  return outcome.result;
}

test('server records the same score as the client for every twist (perfect presses)', async () => {
  for (const twist of TWISTS) {
    const spec: GlassSpec = { model: 'flute', line: 0.75, flow: 1, twist, customer: 'x' };
    const holds = idealHolds(spec);
    const client = pourSequence(spec, holds);
    const server = await serverScore(spec, holds);
    assert.equal(client.score, 100, `${twist}: perfect presses should score 100 on the client`);
    assert.equal(server.score, client.score, `${twist}: server ${server.score} ≠ client ${client.score}`);
    assert.equal(server.overflow, client.overflow, `${twist}: overflow differs`);
  }
});

test('server matches the client on imperfect layered presses too', async () => {
  for (const twist of ['layers2', 'layers3'] as const) {
    const spec: GlassSpec = { model: 'pint', line: 0.8, flow: 1.1, twist, customer: 'x' };
    for (const factor of [0.6, 0.9, 1.15, 1.6]) {
      const holds = idealHolds(spec).map((h) => Math.round(h * factor));
      const client = pourSequence(spec, holds);
      const server = await serverScore(spec, holds);
      assert.equal(server.score, client.score, `${twist} ×${factor}: server ${server.score} ≠ client ${client.score}`);
    }
  }
});

test('single-press glasses keep the §7 holdMs path', async () => {
  const spec: GlassSpec = { model: 'pint', line: 0.7, flow: 1.0, twist: 'none', customer: 'x' };
  for (const holdMs of [0, 500, 1500, 1840, 3000, 10_000]) {
    const client = pourSequence(spec, [holdMs]);
    const server = await serverScore(spec, [holdMs]);
    assert.equal(server.score, client.score);
    assert.equal(server.level, Math.min(client.level, 1));
    assert.equal(server.overflow, client.overflow);
  }
});

test('malformed holds are rejected without writing', async () => {
  const spec: GlassSpec = { model: 'pint', line: 0.7, flow: 1.0, twist: 'layers2', customer: 'x' };
  const day: DailyService = { dayId: '2026-11-24', night: 24, location: 'cafe', glasses: [spec] };
  const bad: number[][] = [[], [1, 2, 3, 4], [-1, 200], [Number.NaN, 300], [70_000, 10]];
  for (const holds of bad) {
    const store = new MemoryStore();
    const outcome = await pourGlass(store, day, { username: 'u', dayId: day.dayId, glassIndex: 0, holdMs: 500, holds });
    assert.equal(outcome.ok, false, `holds ${JSON.stringify(holds)} should be rejected`);
    assert.deepEqual(await store.hGetAll(poursKey(day.dayId, 'u')), {});
  }
});
