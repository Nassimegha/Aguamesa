// src/client/game/glassMotion.ts — P1
// Pure motion helpers (no three.js: unit-tested in node): damped springs, the liquid slosh,
// and the curves of a glass sliding in and out along the bar.
//
// Every effect here only moves what is DRAWN, and always settles back to exactly 0, so the
// level at rest is still exactly the one computed by shared/pour.ts.

/** A damped spring: x'' = ω²(target − x) − 2ζω·x'. */
export type Spring = { x: number; v: number };

/** Longest physics step: a stiff spring stays stable even when a frame takes 100 ms. */
const MAX_STEP = 1 / 120;

export function createSpring(x = 0, v = 0): Spring {
  return { x, v };
}

/** Moves a spring towards `target` by `dt` seconds (semi-implicit Euler, sub-stepped). */
export function stepSpring(spring: Spring, target: number, omega: number, zeta: number, dt: number): void {
  if (!(dt > 0)) return;
  const steps = Math.ceil(dt / MAX_STEP);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const accel = omega * omega * (target - spring.x) - 2 * zeta * omega * spring.v;
    spring.v += accel * h;
    spring.x += spring.v * h;
  }
}

/** Exponential approach of `current` towards `target` with time constant `tau` seconds. */
export function approach(current: number, target: number, tau: number, dt: number): number {
  if (!(dt > 0)) return current;
  if (tau <= 0) return target;
  return target + (current - target) * Math.exp(-dt / tau);
}

/**
 * Steady-state gain of a spring driven by a sine of angular frequency `drive`. Dividing the
 * target by it keeps the drawn amplitude exactly the one asked for (tilt keeps its max angle).
 */
export function springGain(omega: number, zeta: number, drive: number): number {
  const r = drive / omega;
  return 1 / Math.hypot(1 - r * r, 2 * zeta * r);
}

// --- slosh ------------------------------------------------------------------------------

/**
 * The liquid surface as a plane that can tilt and bob. `slopeX/Z` = height change per metre
 * (dh/dx, dh/dz) in the world; `bob` = vertical offset in metres.
 */
export type Slosh = { slopeX: Spring; slopeZ: Spring; bob: Spring };

export const SLOSH = {
  /** First sloshing mode of a ~3 cm radius glass: ω² ≈ 1.84·g/R → about 3.5 Hz. */
  omega: 22,
  zeta: 0.12,
  /** Max slope (≈ 4 mm at the wall of a pint): keeps the liquid inside the glass. */
  maxSlope: 0.12,
  bobOmega: 16,
  bobZeta: 0.2,
  /** Under these values the surface snaps to exactly flat. */
  restSlope: 2e-4,
  restBob: 2e-5,
} as const;

const G = 9.81;

export function createSlosh(): Slosh {
  return { slopeX: createSpring(), slopeZ: createSpring(), bob: createSpring() };
}

const clampSlope = (s: number): number => Math.max(-SLOSH.maxSlope, Math.min(SLOSH.maxSlope, s));

/**
 * One frame of slosh. `accelX/Z` = horizontal acceleration of the glass (m/s²). A glass that
 * speeds up to +x leaves the liquid behind: it piles up on the −x side (slope −a/g), then
 * rocks back and forth around that and calms down.
 */
export function stepSlosh(slosh: Slosh, dt: number, accelX: number, accelZ: number): void {
  const targetX = clampSlope(-accelX / G);
  const targetZ = clampSlope(-accelZ / G);
  stepSpring(slosh.slopeX, targetX, SLOSH.omega, SLOSH.zeta, dt);
  stepSpring(slosh.slopeZ, targetZ, SLOSH.omega, SLOSH.zeta, dt);
  stepSpring(slosh.bob, 0, SLOSH.bobOmega, SLOSH.bobZeta, dt);
  slosh.slopeX.x = clampSlope(slosh.slopeX.x);
  slosh.slopeZ.x = clampSlope(slosh.slopeZ.x);

  const calm = (s: Spring, target: number, rest: number): boolean =>
    target === 0 && Math.abs(s.x) < rest && Math.abs(s.v) < rest * SLOSH.omega;
  if (calm(slosh.slopeX, targetX, SLOSH.restSlope)) slosh.slopeX.x = slosh.slopeX.v = 0;
  if (calm(slosh.slopeZ, targetZ, SLOSH.restSlope)) slosh.slopeZ.x = slosh.slopeZ.v = 0;
  if (calm(slosh.bob, 0, SLOSH.restBob)) slosh.bob.x = slosh.bob.v = 0;
}

/** Something hit the liquid: push the plane (slope speed, per second) and the height (m/s). */
export function kickSlosh(slosh: Slosh, slopeSpeedX: number, slopeSpeedZ: number, bobSpeed: number): void {
  slosh.slopeX.v += slopeSpeedX;
  slosh.slopeZ.v += slopeSpeedZ;
  slosh.bob.v += bobSpeed;
}

export function isSloshCalm(slosh: Slosh): boolean {
  return (
    slosh.slopeX.x === 0 &&
    slosh.slopeX.v === 0 &&
    slosh.slopeZ.x === 0 &&
    slosh.slopeZ.v === 0 &&
    slosh.bob.x === 0 &&
    slosh.bob.v === 0
  );
}

// --- sliding along the bar --------------------------------------------------------------

export const SLIDE = {
  /** Entry: a spring that arrives already moving, slightly under-damped (small recoil). */
  enterOmega: 9,
  enterZeta: 0.8,
  /** Entry is over when the glass is this close (metres) and this slow (m/s). */
  enterRestDistance: 0.0005,
  enterRestSpeed: 0.005,
  /** Exit: constant push, the glass speeds up and leaves the screen. */
  exitSeconds: 0.5,
  /** Lean of the glass against its acceleration (radians per m/s²), and its wobble. */
  leanPerAccel: 0.012,
  maxLean: 0.12,
  leanOmega: 17,
  leanZeta: 0.25,
} as const;

/** Offset (metres along the slide axis) of a glass that started sliding in from `distance`. */
export function createEntry(distance: number): Spring {
  // Arrives moving at about ω·d: it decelerates into place instead of starting from rest.
  return createSpring(distance, -SLIDE.enterOmega * distance);
}

/** Steps an entry; returns true once the glass is in place (the offset is then exactly 0). */
export function stepEntry(entry: Spring, dt: number): boolean {
  stepSpring(entry, 0, SLIDE.enterOmega, SLIDE.enterZeta, dt);
  if (Math.abs(entry.x) < SLIDE.enterRestDistance && Math.abs(entry.v) < SLIDE.enterRestSpeed) {
    entry.x = 0;
    entry.v = 0;
    return true;
  }
  return false;
}

/** Offset of a leaving glass `seconds` after it started to leave (constant acceleration). */
export function exitOffset(seconds: number, distance: number): number {
  const k = Math.min(Math.max(seconds / SLIDE.exitSeconds, 0), 1);
  return distance * k * k;
}

/** Lean spring: follows the acceleration along the slide (it tips back when pushed). */
export function stepLean(lean: Spring, accel: number, dt: number): void {
  const target = Math.max(-SLIDE.maxLean, Math.min(SLIDE.maxLean, accel * SLIDE.leanPerAccel));
  stepSpring(lean, target, SLIDE.leanOmega, SLIDE.leanZeta, dt);
}
