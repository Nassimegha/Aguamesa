// src/client/game/audio.test.ts — P1
// The parts of the sound and crowd-line code that don't need a browser.

/// <reference types="node" />

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createGameAudio, dropPitch, pourPitch } from './audio.ts';
import { beatLabel } from './crowdLine.ts';

test('the pour sound rises in pitch as the glass fills', () => {
  let previous = 0;
  for (let level = 0; level <= 1.0001; level += 0.05) {
    const pitch = pourPitch(level);
    assert.ok(pitch > previous, `level ${level}`);
    previous = pitch;
  }
  assert.equal(pourPitch(0), 380);
  assert.equal(pourPitch(1), 1900);
});

test('the pitch rises faster near the top (like a real glass)', () => {
  const bottomStep = pourPitch(0.2) - pourPitch(0.1);
  const topStep = pourPitch(0.9) - pourPitch(0.8);
  assert.ok(topStep > bottomStep * 2);
});

test('pitches stay in range for out-of-range levels', () => {
  assert.equal(pourPitch(-1), pourPitch(0));
  assert.equal(pourPitch(1.5), pourPitch(1));
  assert.equal(dropPitch(2), dropPitch(1));
  assert.ok(dropPitch(0.9) > dropPitch(0.1));
});

test('crowd label: "Beat 82%", clamped to 0..100', () => {
  assert.equal(beatLabel(82), 'Beat 82%');
  assert.equal(beatLabel(82.6), 'Beat 83%');
  assert.equal(beatLabel(-5), 'Beat 0%');
  assert.equal(beatLabel(140), 'Beat 100%');
});

// --- first pour: the context is still resuming on the very first press -------------------

type Played = string[];

/** A node/param stand-in: any property is a no-op function that returns another stand-in. */
function fakeNode(): unknown {
  const target = (): unknown => fakeNode();
  return new Proxy(target, {
    get: (_t, prop) => {
      if (prop === 'getChannelData') return () => new Float32Array(8);
      if (prop === 'connect') return () => fakeNode();
      return prop === 'then' ? undefined : fakeNode();
    },
    set: () => true,
  });
}

/** Installs a fake window + AudioContext whose resume() resolves on a later microtask. */
function installFakeAudio(): { resolveResume(): void; restore(): void } {
  let release: () => void = () => {};
  class FakeContext {
    state = 'suspended';
    sampleRate = 8;
    currentTime = 0;
    destination = fakeNode();
    createGain = fakeNode;
    createBuffer = fakeNode;
    createBufferSource = fakeNode;
    createBiquadFilter = fakeNode;
    createOscillator = fakeNode;
    resume(): Promise<void> {
      return new Promise((resolve) => {
        release = () => {
          this.state = 'running';
          resolve();
        };
      });
    }
    close(): Promise<void> {
      return Promise.resolve();
    }
  }
  const fakeWindow = {
    AudioContext: FakeContext,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const saved = ['window', 'localStorage'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  Reflect.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true });
  Reflect.defineProperty(globalThis, 'localStorage', {
    value: { getItem: () => null, setItem: () => {} },
    configurable: true,
    writable: true,
  });
  return {
    resolveResume: () => release(),
    restore: () => {
      for (const [key, descriptor] of saved) {
        if (descriptor) Reflect.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

test('the first pour makes sound once the context has resumed (still held)', async () => {
  const fake = installFakeAudio();
  try {
    const played: Played = [];
    const sound = createGameAudio({ onPlay: (name) => played.push(name) });
    sound.pourStart(); // first press: context is 'suspended' right now
    assert.deepEqual(played, []);
    fake.resolveResume();
    await tick();
    assert.deepEqual(played, ['pour']);
    sound.dispose();
  } finally {
    fake.restore();
  }
});

test('a first press released before the context resumed stays silent', async () => {
  const fake = installFakeAudio();
  try {
    const played: Played = [];
    const sound = createGameAudio({ onPlay: (name) => played.push(name) });
    sound.pourStart();
    sound.pourStop(0.5); // released before resume finished
    fake.resolveResume();
    await tick();
    assert.ok(!played.includes('pour'));
    sound.dispose();
  } finally {
    fake.restore();
  }
});

test('a muted first pour stays silent', async () => {
  const fake = installFakeAudio();
  try {
    const played: Played = [];
    const sound = createGameAudio({ onPlay: (name) => played.push(name) });
    sound.setMuted(true);
    sound.pourStart();
    fake.resolveResume();
    await tick();
    assert.deepEqual(played, []);
    sound.dispose();
  } finally {
    fake.restore();
  }
});

test('muting during the first press cancels the pending pour', async () => {
  const fake = installFakeAudio();
  try {
    const played: Played = [];
    const sound = createGameAudio({ onPlay: (name) => played.push(name) });
    sound.pourStart();
    sound.setMuted(true);
    fake.resolveResume();
    await tick();
    assert.deepEqual(played, []);
    sound.dispose();
  } finally {
    fake.restore();
  }
});
