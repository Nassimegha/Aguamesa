// src/client/game/streamPhysics.ts — P1
// Pure maths for the pour stream and its splash droplets (no three.js: unit-tested in node).
//
//   - The stream speeds up as it falls (v² = v0² + 2gh). The same amount of liquid goes
//     through every slice, so a faster slice is thinner (continuity: r = r0·√(v0/v)).
//   - Droplets are a fixed pool in typed arrays: no allocation per frame.

export const GRAVITY = 9.81;

/** Speed (m/s) of the liquid after falling `fallen` metres, leaving the bottle at `exitSpeed`. */
export function streamSpeed(fallen: number, exitSpeed: number): number {
  return Math.sqrt(exitSpeed * exitSpeed + 2 * GRAVITY * Math.max(0, fallen));
}

/** Radius of the stream `fallen` metres under the bottle (continuity of the flow). */
export function streamRadius(fallen: number, exitRadius: number, exitSpeed: number): number {
  return exitRadius * Math.sqrt(exitSpeed / streamSpeed(fallen, exitSpeed));
}

/** Distance fallen after `seconds` with a starting downward speed `v0`. */
export function fallDistance(seconds: number, v0: number): number {
  const t = Math.max(0, seconds);
  return v0 * t + 0.5 * GRAVITY * t * t;
}

/** Starting downward speed so that something falls `height` metres in exactly `seconds`. */
export function launchSpeedFor(height: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.max(0, (height - 0.5 * GRAVITY * seconds * seconds) / seconds);
}

// --- droplets ---------------------------------------------------------------------------

export type DropletPool = {
  readonly capacity: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z: Float64Array;
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly vz: Float64Array;
  /** Radius in metres. */
  readonly size: Float64Array;
  /** 1 = flying, 0 = free slot. */
  readonly alive: Uint8Array;
  /** Next slot to use (round robin: when full, the oldest droplet is replaced). */
  next: number;
};

export type Vec3 = { x: number; y: number; z: number };

/** Called when a droplet falls back into the liquid. */
export type LandingListener = (x: number, z: number, speed: number, size: number) => void;

/** Bounce left after a droplet hits the inner wall of the glass. */
const WALL_RESTITUTION = 0.3;

export function createDropletPool(capacity: number): DropletPool {
  return {
    capacity,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    z: new Float64Array(capacity),
    vx: new Float64Array(capacity),
    vy: new Float64Array(capacity),
    vz: new Float64Array(capacity),
    size: new Float64Array(capacity),
    alive: new Uint8Array(capacity),
    next: 0,
  };
}

export function spawnDroplet(pool: DropletPool, position: Vec3, velocity: Vec3, size: number): void {
  if (pool.capacity === 0) return;
  const i = pool.next;
  pool.next = (i + 1) % pool.capacity;
  pool.x[i] = position.x;
  pool.y[i] = position.y;
  pool.z[i] = position.z;
  pool.vx[i] = velocity.x;
  pool.vy[i] = velocity.y;
  pool.vz[i] = velocity.z;
  pool.size[i] = size;
  pool.alive[i] = 1;
}

export function clearDroplets(pool: DropletPool): void {
  pool.alive.fill(0);
}

/**
 * Moves every droplet by `dt` seconds under gravity. A droplet stays inside the glass (it
 * bounces off a vertical wall of radius `wallRadius` around `cx, cz`) and lands when it
 * falls back under `floorY` (the liquid surface): `onLand` is called and its slot is freed.
 * Returns how many droplets are still flying.
 */
export function stepDroplets(
  pool: DropletPool,
  dt: number,
  floorY: number,
  cx: number,
  cz: number,
  wallRadius: number,
  onLand?: LandingListener,
): number {
  let flying = 0;
  for (let i = 0; i < pool.capacity; i++) {
    if (pool.alive[i] === 0) continue;
    pool.vy[i] = pool.vy[i]! - GRAVITY * dt;
    pool.x[i] = pool.x[i]! + pool.vx[i]! * dt;
    pool.y[i] = pool.y[i]! + pool.vy[i]! * dt;
    pool.z[i] = pool.z[i]! + pool.vz[i]! * dt;

    const dx = pool.x[i]! - cx;
    const dz = pool.z[i]! - cz;
    const r = Math.hypot(dx, dz);
    if (r > wallRadius && r > 0) {
      const nx = dx / r;
      const nz = dz / r;
      const outward = pool.vx[i]! * nx + pool.vz[i]! * nz;
      if (outward > 0) {
        pool.vx[i] = pool.vx[i]! - (1 + WALL_RESTITUTION) * outward * nx;
        pool.vz[i] = pool.vz[i]! - (1 + WALL_RESTITUTION) * outward * nz;
      }
      pool.x[i] = cx + nx * wallRadius;
      pool.z[i] = cz + nz * wallRadius;
    }

    if (pool.vy[i]! < 0 && pool.y[i]! <= floorY) {
      pool.alive[i] = 0;
      const speed = Math.hypot(pool.vx[i]!, pool.vy[i]!, pool.vz[i]!);
      onLand?.(pool.x[i]!, pool.z[i]!, speed, pool.size[i]!);
      continue;
    }
    flying++;
  }
  return flying;
}
