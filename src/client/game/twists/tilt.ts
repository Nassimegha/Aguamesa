// src/client/game/twists/tilt.ts — P1
// tilt: the boat rocks, so the glass tilts left and right. The liquid surface stays flat
// in the world (liquid.ts works in world space), so it looks tilted inside the glass.
// Score: the glass spills TILT_MARGIN below the rim (shared/pour.ts: overflowLimit).
//
// The glass has weight: it follows the seeded rocking through a damped spring (it lags and
// eases into each swing instead of a pure sine), rocks in gently when it arrives, and
// settles upright with a small wobble once the pour is done. The spring gain is cancelled,
// so the swings still reach MAX_ANGLE: same difficulty as before.

import { twistSeed } from '../../../shared/pour';
import { approach, createSpring, springGain, stepSpring } from '../glassMotion';
import type { TwistContext, TwistVisual } from './types';

const MAX_ANGLE = 0.13; // radians (~7.5°)
const PERIOD_SECONDS = 2.6;
const OMEGA = 7; // spring of the glass on the rocking counter (rad/s)
const ZETA = 0.6;
const ROCK_IN_SECONDS = 0.5; // time constant of the rocking when the glass arrives
const SETTLE_SECONDS = 0.6; // ...and when the pour is done

export function createTilt({ glass, spec }: TwistContext): TwistVisual {
  const phase = twistSeed(spec, 'tilt') * Math.PI * 2;
  const start = { x: glass.root.rotation.x, z: glass.root.rotation.z };
  const drive = (Math.PI * 2) / PERIOD_SECONDS;
  const gainZ = springGain(OMEGA, ZETA, drive);
  const gainX = springGain(OMEGA, ZETA, drive * 0.5);
  const rollZ = createSpring();
  const rollX = createSpring();
  let amplitude = 0;

  return {
    update(dt, frame) {
      const done = frame.phase === 'done';
      amplitude = approach(amplitude, done ? 0 : 1, done ? SETTLE_SECONDS : ROCK_IN_SECONDS, dt);
      const t = (frame.time / PERIOD_SECONDS) * Math.PI * 2 + phase;
      stepSpring(rollZ, (amplitude * MAX_ANGLE * Math.sin(t)) / gainZ, OMEGA, ZETA, dt);
      stepSpring(rollX, (amplitude * MAX_ANGLE * 0.35 * Math.sin(t * 0.5)) / gainX, OMEGA, ZETA, dt);
      glass.root.rotation.z = start.z + rollZ.x;
      glass.root.rotation.x = start.x + rollX.x;
    },
    dispose() {
      glass.root.rotation.x = start.x;
      glass.root.rotation.z = start.z;
    },
  };
}
