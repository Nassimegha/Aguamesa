// src/client/game/glassMotion.test.ts — P1
// Springs, slosh and slide curves: they must stay stable and always settle on exactly 0,
// so the drawn level at rest is the one from shared/pour.ts.

/// <reference types="node" />

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SLIDE,
  SLOSH,
  approach,
  createEntry,
  createSlosh,
  createSpring,
  exitOffset,
  isSloshCalm,
  kickSlosh,
  springGain,
  stepEntry,
  stepLean,
  stepSlosh,
  stepSpring,
} from './glassMotion.ts';

test('a spring reaches its target and is stable with huge frames', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 10, 0.25]) {
    const s = createSpring(1);
    for (let t = 0; t < 3; t += dt) stepSpring(s, 0, 22, 0.12, dt);
    assert.ok(Math.abs(s.x) < 0.02, `dt ${dt}: x ${s.x}`);
  }
  const s = createSpring(0.3, 1);
  stepSpring(s, 0, 9, 0.7, 0); // no time, no change
  assert.deepEqual(s, { x: 0.3, v: 1 });
});

test('approach is exponential and exact at the limits', () => {
  assert.equal(approach(0, 1, 0.5, 0), 0);
  assert.equal(approach(0, 1, 0, 0.1), 1);
  assert.ok(Math.abs(approach(0, 1, 0.5, 0.5) - (1 - Math.exp(-1))) < 1e-12);
});

test('springGain cancels the steady-state amplitude of a driven spring', () => {
  const omega = 7;
  const zeta = 0.6;
  const drive = (2 * Math.PI) / 2.6;
  const gain = springGain(omega, zeta, drive);
  const s = createSpring();
  let peak = 0;
  const dt = 1 / 240;
  for (let t = 0; t < 30; t += dt) {
    stepSpring(s, Math.sin(drive * t) / gain, omega, zeta, dt);
    if (t > 20) peak = Math.max(peak, Math.abs(s.x));
  }
  assert.ok(Math.abs(peak - 1) < 0.01, `peak ${peak}`);
});

test('slosh: an accelerating glass tilts the surface against the push, then calms to exactly 0', () => {
  const slosh = createSlosh();
  for (let i = 0; i < 30; i++) stepSlosh(slosh, 1 / 60, 4, 0);
  assert.ok(slosh.slopeX.x < 0, 'liquid piles up behind');
  assert.ok(Math.abs(slosh.slopeX.x) <= SLOSH.maxSlope);
  for (let i = 0; i < 60 * 10; i++) stepSlosh(slosh, 1 / 60, 0, 0);
  assert.ok(isSloshCalm(slosh), JSON.stringify(slosh));
});

test('slosh: a teleport-sized acceleration is clamped', () => {
  const slosh = createSlosh();
  for (let i = 0; i < 10; i++) stepSlosh(slosh, 0.1, 1e6, -1e6);
  assert.ok(Math.abs(slosh.slopeX.x) <= SLOSH.maxSlope);
  assert.ok(Math.abs(slosh.slopeZ.x) <= SLOSH.maxSlope);
  assert.ok(Number.isFinite(slosh.slopeX.v));
});

test('slosh: a kick (ice cube) bobs the surface and settles to exactly 0', () => {
  const slosh = createSlosh();
  kickSlosh(slosh, 0.5, -0.3, -0.05);
  stepSlosh(slosh, 1 / 60, 0, 0);
  assert.ok(slosh.bob.x < 0);
  for (let i = 0; i < 60 * 10; i++) stepSlosh(slosh, 1 / 60, 0, 0);
  assert.ok(isSloshCalm(slosh));
});

test('entry slide arrives moving, barely overshoots, and ends exactly in place', () => {
  const d = 0.5;
  const entry = createEntry(d);
  assert.ok(entry.v < 0, 'already moving in');
  let minX = d;
  let done = false;
  let t = 0;
  for (; t < 3 && !done; t += 1 / 60) {
    done = stepEntry(entry, 1 / 60);
    minX = Math.min(minX, entry.x);
  }
  assert.ok(done, 'settles');
  assert.ok(t < 2, `took ${t}s`);
  assert.equal(entry.x, 0);
  assert.equal(entry.v, 0);
  assert.ok(minX > -0.05 * d, `overshoot ${minX}`); // a small recoil only
});

test('exit slide speeds up and ends at the full distance', () => {
  assert.equal(exitOffset(0, 0.6), 0);
  assert.equal(exitOffset(SLIDE.exitSeconds, 0.6), 0.6);
  assert.equal(exitOffset(10, 0.6), 0.6);
  const a = exitOffset(SLIDE.exitSeconds * 0.25, 1);
  const b = exitOffset(SLIDE.exitSeconds * 0.5, 1) - a;
  assert.ok(b > a, 'accelerates');
});

test('lean follows the acceleration, is clamped, and wobbles back to 0', () => {
  const lean = createSpring();
  for (let i = 0; i < 60; i++) stepLean(lean, 1000, 1 / 60);
  assert.ok(lean.x > 0 && lean.x <= SLIDE.maxLean * 1.3);
  for (let i = 0; i < 60 * 3; i++) stepLean(lean, 0, 1 / 60);
  assert.ok(Math.abs(lean.x) < 1e-3);
});
