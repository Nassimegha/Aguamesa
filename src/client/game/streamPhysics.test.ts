// src/client/game/streamPhysics.test.ts — P1
// The pour stream (gravity, thinning) and the splash droplet pool.

/// <reference types="node" />

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  GRAVITY,
  createDropletPool,
  fallDistance,
  launchSpeedFor,
  spawnDroplet,
  stepDroplets,
  streamRadius,
  streamSpeed,
} from './streamPhysics.ts';

const close = (a: number, b: number, eps = 1e-9): void => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('the stream speeds up with gravity: v² = v0² + 2gh', () => {
  close(streamSpeed(0, 0.6), 0.6);
  close(streamSpeed(0.3, 0.6) ** 2, 0.36 + 2 * GRAVITY * 0.3);
  close(streamSpeed(-1, 0.6), 0.6); // above the bottle: no negative fall
});

test('the stream gets thinner as it falls (same flow through every slice)', () => {
  const r0 = 0.004;
  close(streamRadius(0, r0, 0.6), r0);
  let previous = r0;
  for (const h of [0.05, 0.1, 0.2, 0.3]) {
    const r = streamRadius(h, r0, 0.6);
    assert.ok(r < previous, `radius must shrink at ${h} m`);
    // Continuity: r² · v is the same everywhere.
    close(r * r * streamSpeed(h, 0.6), r0 * r0 * 0.6, 1e-12);
    previous = r;
  }
  // After ~30 cm the stream is about half as wide: visible, but not a thread.
  const ratio = streamRadius(0.3, r0, 0.6) / r0;
  assert.ok(ratio > 0.4 && ratio < 0.6, `ratio ${ratio}`);
});

test('fallDistance and launchSpeedFor agree', () => {
  close(fallDistance(0, 2), 0);
  close(fallDistance(-1, 2), 0);
  close(fallDistance(0.1, 0), 0.5 * GRAVITY * 0.01);
  const v0 = launchSpeedFor(0.3, 0.12);
  close(fallDistance(0.12, v0), 0.3);
  // Too short a drop for the time asked: it just falls from rest.
  assert.equal(launchSpeedFor(0.01, 1), 0);
  assert.equal(launchSpeedFor(0.3, 0), 0);
});

test('a droplet thrown up falls back and lands on the surface once', () => {
  const pool = createDropletPool(4);
  spawnDroplet(pool, { x: 0, y: 0, z: 0 }, { x: 0, y: 0.4, z: 0 }, 0.0015);
  const landings: number[] = [];
  let flying = 1;
  let t = 0;
  while (flying > 0 && t < 2) {
    flying = stepDroplets(pool, 1 / 60, 0, 0, 0, 1, (_x, _z, speed) => landings.push(speed));
    t += 1 / 60;
  }
  assert.equal(landings.length, 1);
  // Flight time ≈ 2·v/g ≈ 0.08 s, and it lands about as fast as it left.
  assert.ok(t > 0.06 && t < 0.12, `flight ${t}`);
  assert.ok(landings[0]! > 0.2 && landings[0]! < 0.6, `landing speed ${landings[0]}`);
  assert.equal(stepDroplets(pool, 1 / 60, 0, 0, 0, 1), 0);
});

test('droplets stay inside the glass wall', () => {
  const pool = createDropletPool(1);
  spawnDroplet(pool, { x: 0, y: 0, z: 0 }, { x: 2, y: 0.5, z: 1 }, 0.001);
  const wall = 0.03;
  for (let i = 0; i < 30; i++) {
    stepDroplets(pool, 1 / 60, -1, 0, 0, wall);
    assert.ok(Math.hypot(pool.x[0]!, pool.z[0]!) <= wall + 1e-12);
  }
});

test('a full pool reuses the oldest slot', () => {
  const pool = createDropletPool(2);
  for (let i = 0; i < 3; i++) spawnDroplet(pool, { x: i, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, 0.001);
  assert.deepEqual([...pool.x], [2, 1]);
  assert.deepEqual([...pool.alive], [1, 1]);
});
