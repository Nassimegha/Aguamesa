// P2 (Nassime) : les routes de l'île qui s'allument devant le joueur.
// Une boucle de chemin (le chemin de build_map.py + un raccourci Château ↔ Café posé ici sur le
// terrain), des lampadaires tout le long, et quand le joueur part vers un lieu :
//  - les lampes de SA route s'allument une à une devant lui, comme une vague (petit son doux) ;
//  - une bande lumineuse au sol suit la route ;
//  - derrière lui, les lampes s'éteignent doucement ; les autres routes restent éteintes.
// Léger pour le mobile : 2 InstancedMesh (poteaux, globes), 1 Points (halos), 1 ruban au sol,
// soit 4 draw calls, et AUCUNE PointLight par lampe (une seule lumière suit le joueur, dans map.ts).
import * as THREE from 'three';
import type { HeightSampler } from './map';

/** A closed loop of points on the ground, with the distance travelled at each point. */
export type RouteLoop = {
  readonly points: readonly THREE.Vector3[];
  /** cum[i] = distance along the loop from points[0] to points[i]. */
  readonly cum: readonly number[];
  readonly length: number;
  /** Ground point at distance s (any real s: wraps around the loop). */
  at(s: number, out?: THREE.Vector3): THREE.Vector3;
  /** Unit direction of travel at distance s (increasing s). */
  dirAt(s: number, out?: THREE.Vector3): THREE.Vector3;
};

export function wrap(s: number, L: number): number {
  return ((s % L) + L) % L;
}

/**
 * The island path is open (Café → … → Castle). This closes it with a short cut from the Castle
 * back to the Café, laid on the terrain, so every place can be reached by the shorter way.
 */
export function buildLoop(path: readonly THREE.Vector3[], terrain: HeightSampler): RouteLoop {
  const pts = path.map((p) => p.clone());
  const a = path[path.length - 1]!;
  const b = path[0]!;
  // a gentle curve, pulled a little toward the island's centre (away from the shore)
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const ctrl = mid.clone().multiplyScalar(0.72);
  const dist = a.distanceTo(b);
  const n = Math.max(2, Math.round(dist / 2.4));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * ctrl.x + t * t * b.x;
    const z = (1 - t) * (1 - t) * a.z + 2 * (1 - t) * t * ctrl.z + t * t * b.z;
    pts.push(new THREE.Vector3(x, Math.max(terrain.height(x, z), 0.1) + 0.05, z));
  }
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
  const length = cum[cum.length - 1]! + pts[pts.length - 1]!.distanceTo(pts[0]!);

  function seg(s: number): { i: number; j: number; f: number } {
    const w = wrap(s, length);
    // binary search the segment
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (cum[m]! <= w) lo = m;
      else hi = m - 1;
    }
    const i = lo;
    const j = (i + 1) % pts.length;
    const segLen = (j === 0 ? length : cum[j]!) - cum[i]!;
    return { i, j, f: segLen > 1e-6 ? (w - cum[i]!) / segLen : 0 };
  }
  return {
    points: pts,
    cum,
    length,
    at(s, out = new THREE.Vector3()) {
      const { i, j, f } = seg(s);
      return out.lerpVectors(pts[i]!, pts[j]!, f);
    },
    dirAt(s, out = new THREE.Vector3()) {
      const { i, j } = seg(s);
      out.subVectors(pts[j]!, pts[i]!);
      out.y = 0;
      return out.lengthSq() > 1e-9 ? out.normalize() : out.set(0, 0, 1);
    },
  };
}

/** A trip along the loop: from `from`, `dir` = +1 or -1, over `distance`. */
export type RouteTrip = { from: number; dir: 1 | -1; distance: number };

/** Shortest trip between two distances on the loop. */
export function shortestTrip(loop: RouteLoop, from: number, to: number): RouteTrip {
  const fwd = wrap(to - from, loop.length);
  const back = loop.length - fwd;
  return fwd <= back ? { from, dir: 1, distance: fwd } : { from, dir: -1, distance: back };
}

// ------------------------------------------------------------------------- sound
// A very soft rising "ting" per lamp, made on the fly (no audio file). Respects the game's mute.
let audioCtx: AudioContext | null = null;
function ting(index: number): void {
  try {
    if (localStorage.getItem('aguamesa.muted') === '1') return;
  } catch {
    /* no storage: play */
  }
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = 660 * Math.pow(2, (index % 8) / 12);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.5);
  } catch {
    /* audio unavailable: silent lamps */
  }
}

// ------------------------------------------------------------------------- the lights
export type RouteLights = {
  /** Lights the route of a new trip (the wave starts at the player). */
  startTrip(trip: RouteTrip): void;
  /**
   * Every frame: `travelled` = distance done on the current trip, `night` 0..1, `arrived` once
   * the player stopped (the lamps then fade out behind them, the last few stay on a moment).
   */
  update(dt: number, travelled: number, night: number, arrived: boolean): void;
  readonly objects: THREE.Object3D[];
  dispose(): void;
};

const LAMP_SPACING = 7;
const LAMP_HEIGHT = 2.3;
const WARM = new THREE.Color('#ffc46a');
const UNLIT = new THREE.Color('#3a3226');

export function createRouteLights(loop: RouteLoop, soft: THREE.Texture, layer: number): RouteLights {
  // --- lamp positions: every ~7 m, alternating sides of the path
  const lamps: { pos: THREE.Vector3; s: number; glow: number; target: number; lit: boolean }[] = [];
  const side = new THREE.Vector3();
  let k = 0;
  for (let s = LAMP_SPACING * 0.5; s < loop.length; s += LAMP_SPACING, k++) {
    const p = loop.at(s);
    const d = loop.dirAt(s);
    side.set(-d.z, 0, d.x).multiplyScalar(k % 2 ? 1.7 : -1.7);
    lamps.push({ pos: p.clone().add(side), s, glow: 0, target: 0, lit: false });
  }

  const postGeo = new THREE.CylinderGeometry(0.06, 0.09, LAMP_HEIGHT, 6);
  postGeo.translate(0, LAMP_HEIGHT / 2, 0);
  const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.7, metalness: 0.4 }), lamps.length);
  const headGeo = new THREE.SphereGeometry(0.22, 10, 8);
  headGeo.translate(0, LAMP_HEIGHT + 0.12, 0);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), lamps.length);
  const m = new THREE.Matrix4();
  lamps.forEach((l, i) => {
    m.makeTranslation(l.pos.x, l.pos.y - 0.05, l.pos.z);
    posts.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
    heads.setColorAt(i, UNLIT);
  });
  posts.castShadow = false;

  // --- halos: one Points draw call, per-lamp alpha
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.pos.x, l.pos.y + LAMP_HEIGHT + 0.12, l.pos.z]), 3));
  const haloAlpha = new THREE.Float32BufferAttribute(new Float32Array(lamps.length), 1);
  haloGeo.setAttribute('aAlpha', haloAlpha);
  const halos = new THREE.Points(
    haloGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: soft }, uColor: { value: WARM }, uSize: { value: 340 } },
      vertexShader: `attribute float aAlpha; varying float vA; uniform float uSize;
        void main(){ vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; varying float vA;
        void main(){ float a = texture2D(uMap, gl_PointCoord).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(uColor * a, a); }`,
    }),
  );
  halos.frustumCulled = false;

  // --- ground band along the whole loop: lit only on the current trip, near and ahead of the player
  const W = 0.75;
  const pos: number[] = [];
  const sAttr: number[] = [];
  const across: number[] = [];
  const idx: number[] = [];
  const n = loop.points.length;
  for (let i = 0; i <= n; i++) {
    const p = loop.points[i % n]!;
    const s = i === n ? loop.length : loop.cum[i]!;
    const d = loop.dirAt(s + 0.01);
    for (const sd of [-1, 1]) {
      pos.push(p.x - d.z * W * sd, p.y + 0.08, p.z + d.x * W * sd);
      sAttr.push(s);
      across.push(sd);
    }
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bandGeo.setAttribute('aS', new THREE.Float32BufferAttribute(sAttr, 1));
  bandGeo.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 1));
  bandGeo.setIndex(idx);
  const bandU = {
    uFrom: { value: 0 },
    uDir: { value: 1 },
    uLen: { value: loop.length },
    uTrip: { value: 0 },
    uBack: { value: 0 }, // lit from this trip distance...
    uFront: { value: 0 }, // ...to this one
    uAlpha: { value: 0 },
    uTime: { value: 0 },
    uColor: { value: WARM },
  };
  const band = new THREE.Mesh(
    bandGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: bandU,
      vertexShader: `attribute float aS; attribute float aAcross; varying float vS; varying float vX;
        void main(){ vS = aS; vX = aAcross; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uFrom, uDir, uLen, uTrip, uBack, uFront, uAlpha, uTime; uniform vec3 uColor;
        varying float vS; varying float vX;
        void main(){
          float r = mod((vS - uFrom) * uDir + uLen * 4.0, uLen); // distance along this trip
          if (r > uTrip + 0.5) discard;
          float on = smoothstep(uBack - 3.0, uBack, r) * (1.0 - smoothstep(uFront, uFront + 4.0, r));
          float edge = 1.0 - smoothstep(0.35, 1.0, abs(vX));
          float shimmer = 0.85 + 0.15 * sin(r * 0.9 - uTime * 4.0);
          float a = on * edge * shimmer * uAlpha;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor * a, a);
        }`,
    }),
  );
  band.renderOrder = 3;
  band.frustumCulled = false;

  const objects: THREE.Object3D[] = [posts, heads, halos, band];
  for (const o of [heads, halos, band]) o.layers.set(layer); // not in the sea reflection

  let trip: RouteTrip | null = null;
  let front = 0;
  let back = 0;
  let time = 0;
  let afterArrive = 0;
  let tingCount = 0;
  const c = new THREE.Color();

  function tripDistance(s: number): number {
    if (!trip) return Infinity;
    return wrap((s - trip.from) * trip.dir, loop.length);
  }

  return {
    objects,
    startTrip(t) {
      trip = t;
      front = 0;
      back = 0;
      afterArrive = 0;
      tingCount = 0;
      for (const l of lamps) l.lit = false;
      bandU.uFrom.value = t.from;
      bandU.uDir.value = t.dir;
      bandU.uTrip.value = t.distance;
    },
    update(dt, travelled, night, arrived) {
      time += dt;
      bandU.uTime.value = time;
      if (trip) {
        // the wave runs ahead of the player, 3x faster, and reaches the place first
        front = Math.min(trip.distance + 2, Math.max(front + dt * 22, travelled + 6));
        if (arrived) afterArrive += dt;
        // behind the player the light goes out; after arrival the whole route fades out
        back = arrived ? Math.max(back, travelled - 10 + afterArrive * 12) : Math.max(0, travelled - 10);
        bandU.uBack.value = back;
        bandU.uFront.value = front;
      }
      // the band shows by day too (softer), the lamps only matter at night
      const bandTarget = trip && afterArrive < 3 ? 0.25 + 0.55 * night : 0;
      bandU.uAlpha.value += (bandTarget - bandU.uAlpha.value) * Math.min(1, dt * 3);

      const idle = 0.06 * night; // a faint glow on every lamp at night
      lamps.forEach((l, i) => {
        const r = tripDistance(l.s);
        const onRoute = trip !== null && r <= trip.distance + 3;
        const lit = onRoute && r <= front && r >= back - 3;
        if (lit && !l.lit && night > 0.3) ting(tingCount++);
        l.lit = lit;
        l.target = lit ? 1 : idle;
        l.glow += (l.target - l.glow) * Math.min(1, dt * (lit ? 9 : 1.6));
        const g = l.glow * (0.35 + 0.65 * night);
        c.copy(UNLIT).lerp(WARM, Math.min(1, g * 1.4));
        heads.setColorAt(i, c);
        haloAlpha.setX(i, g * (0.25 + 0.75 * night));
      });
      if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
      haloAlpha.needsUpdate = true;
    },
    dispose() {
      postGeo.dispose();
      headGeo.dispose();
      haloGeo.dispose();
      bandGeo.dispose();
      posts.dispose();
      heads.dispose();
      for (const o of [posts.material, heads.material, halos.material, band.material]) {
        if (Array.isArray(o)) o.forEach((x) => x.dispose());
        else o.dispose();
      }
    },
  };
}
