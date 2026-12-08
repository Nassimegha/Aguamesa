// src/client/game/liquid.ts — P1
// The liquid inside a glass: ONE light shader, no fluid solver (01 "Pitfalls").
//
// How it works (cheap and mobile-friendly):
//   1. We reuse the glass's LIQUID_SHAPE mesh (the inside of the glass).
//   2. The fragment shader DISCARDS every pixel above the liquid surface.
//   3. Through that cut you see the inside of the far wall (its back faces). We paint
//      back faces in a light "surface" colour, so they read as the top of the liquid. The
//      camera ray is intersected with the surface, so ripples shade the whole top.
//   4. The surface height is the level from pour.ts PLUS visual-only offsets that always
//      settle back to exactly 0: an impact ripple under the stream, rings where drops land,
//      a slosh plane (the glass moved: glassMotion.ts) and a small bob (ice cube).
//   5. The stream falls under gravity: it speeds up and gets thinner (streamPhysics.ts).
//      It hits the surface ~70 ms after the press, and on release its tail detaches and
//      lands exactly when the drip ends (DRIP_MS). Then a few drips, and splash droplets.
//   6. Twists: an optional foam band on top (foam), and up to 3 coloured layers (layers2/3).
//      The surface stays horizontal in the world, so a tilted glass looks right for free.
//
// Everything is driven from outside: call setLevel() / setPouring() and update(dt) each frame.

import * as THREE from 'three';
import { DRIP_MS } from '../../shared/pour';
import { RENDER_ORDER, type Glass } from './glass';
import { approach, createSlosh, kickSlosh, stepSlosh } from './glassMotion';
import {
  clearDroplets,
  createDropletPool,
  fallDistance,
  launchSpeedFor,
  spawnDroplet,
  stepDroplets,
  streamRadius,
} from './streamPhysics';

export interface LiquidColors {
  /** Colour at the bottom of the glass. */
  deep: THREE.ColorRepresentation;
  /** Colour just under the surface. */
  body: THREE.ColorRepresentation;
  /** The top surface (and the meniscus band). */
  surface: THREE.ColorRepresentation;
}

/** Default: warm amber, like the placeholder in P2's glasses. */
export const AMBER: LiquidColors = { deep: 0x9a4a08, body: 0xe9a11f, surface: 0xffe3a3 };

/** Layer colours for layers2 / layers3, bottom to top (grenadine, orange, lemon). */
export const LAYER_COLORS: readonly THREE.ColorRepresentation[] = [0xb3122e, 0xf07a14, 0xf5d547];

export interface Liquid {
  /** The last level given to setLevel(). */
  readonly level: number;
  /** Level shown on screen: 0 = LIQUID_BOTTOM, 1 = LIQUID_TOP. Values above 1 are drawn at 1. */
  setLevel(level: number): void;
  /** Stream on while the finger is down; turning it off releases the last drops. */
  setPouring(pouring: boolean): void;
  /** Foam thickness on top of the liquid, in level units (0 = no foam). Included in setLevel's level. */
  setFoam(thickness: number): void;
  /**
   * Coloured layers (layers twist): `tops` = the levels where each lower layer ends,
   * `colors` = one colour per layer (tops.length + 1, max 3). Empty arrays = one plain liquid.
   */
  setLayers(tops: readonly number[], colors: readonly THREE.ColorRepresentation[]): void;
  setColors(colors: LiquidColors): void;
  /**
   * Something fell into the liquid at the world point `at` (ice cube...): a ring of ripples,
   * a bob and a small slosh. `strength` 1 = an ice cube. Visual only.
   */
  splash(at: THREE.Vector3, strength: number): void;
  /** Call every frame with the frame time in seconds. */
  update(deltaSeconds: number): void;
  /** Puts back the original material and removes the stream. */
  dispose(): void;
}

// --- tuning (metres and seconds, at glass scale 1) --------------------------------------
const WAVE_MAX = 0.0008; // residual sine ripple while pouring
const WAVE_FADE_PER_SECOND = 2.2; // how fast the ripples calm down after release
const STREAM_HEIGHT = 0.28; // above the rim, where the stream starts
const STREAM_EXIT_RADIUS = 0.0042; // at the bottle; thinner lower down (continuity)
const STREAM_EXIT_SPEED = 0.6; // m/s when it leaves the bottle
const STREAM_FRONT_SECONDS = 0.07; // press → the stream touches the surface
const STREAM_TAIL_SECONDS = DRIP_MS / 1000; // release → the tail lands, when the drip ends
const DRIP_DELAYS = [0.06, 0.15, 0.27]; // seconds after release, drops from the bottle
const DRIP_RADIUS = 0.0026;
const SPLASH_PER_SECOND = 22; // droplets thrown up where the stream hits
const DROPLETS = 20;
const IMPACT_RIPPLE = 0.0011; // metres, ripple height around the stream
const RING_HEIGHT = 0.0016; // metres, ring from a strength-1 splash
const RING_DECAY = 3; // per second
const RING_SLOTS = 3;
const FOAM_COLOR = 0xfff6e0;
const NO_LAYER_Y = 1e6; // "above everything": a layer boundary that is never reached
const TELEPORT = 0.2; // metres in one frame: the glass was placed, not moved

const vertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uSurfaceY;   // world height of the calm surface (top of the foam if any)
  uniform float uBottomY;    // world height of level 0
  uniform float uFoamY;      // world height where the foam starts (= uSurfaceY when no foam)
  uniform vec2  uCenter;     // world x/z of the glass axis at the surface
  uniform vec2  uSlope;      // slosh: dh/dx, dh/dz
  uniform float uBob;        // slosh: vertical offset (metres)
  uniform vec3  uImpact;     // x, z, height of the ripple under the stream
  uniform vec4  uRing[${RING_SLOTS}];   // x, z, start time, height
  uniform float uRingSpeed;  // metres per second
  uniform float uRingWidth;  // metres
  uniform float uWave;       // residual sine ripple height in metres
  uniform float uMoving;     // 0 when every offset above is 0: skip the maths
  uniform float uTime;
  uniform vec3  uDeep;
  uniform vec3  uBody;
  uniform vec3  uSurface;
  uniform vec3  uFoam;
  uniform float uLayered;    // 1 when layers are used
  uniform float uLayerTop0;  // world height where layer 0 ends
  uniform float uLayerTop1;  // world height where layer 1 ends
  uniform vec3  uLayer0;
  uniform vec3  uLayer1;
  uniform vec3  uLayer2;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  // Ripples only (no plane): impact + rings + residual sine.
  float ripples(vec2 xz) {
    float h = 0.0;
    vec2 d = xz - uImpact.xy;
    float r = length(d);
    // Travelling waves around the stream, and a small dimple right under it.
    h += uImpact.z * (exp(-r / 0.012) * sin(r * 520.0 - uTime * 36.0) - 0.6 * exp(-r * r / 0.00002));
    for (int i = 0; i < ${RING_SLOTS}; i++) {
      vec4 ring = uRing[i];
      if (ring.w == 0.0) continue;
      float age = uTime - ring.z;
      float x = (length(xz - ring.xy) - age * uRingSpeed) / uRingWidth;
      // A crest followed by a trough, fading as it spreads.
      h += ring.w * exp(-${RING_DECAY.toFixed(1)} * age) * -1.6 * x * exp(-x * x);
    }
    vec2 p = xz - uCenter;
    h += (sin(p.x * 95.0 + uTime * 7.0) * 0.6 + sin(p.y * 80.0 - uTime * 5.3) * 0.4) * uWave;
    return h;
  }

  float surfaceHeight(vec2 xz) {
    if (uMoving < 0.5) return uSurfaceY;
    return uSurfaceY + uBob + dot(uSlope, xz - uCenter) + ripples(xz);
  }

  vec3 bodyColor(float y, float s) {
    float h = clamp((y - uBottomY) / max(s - uBottomY, 1e-4), 0.0, 1.0);
    if (uLayered < 0.5) return mix(uDeep, uBody, h);
    vec3 c = y < uLayerTop0 ? uLayer0 : (y < uLayerTop1 ? uLayer1 : uLayer2);
    return c * mix(0.78, 1.0, h);
  }

  // Light on the surface relative to a calm surface: exactly 1 when it is flat.
  float surfaceLight() {
    if (uMoving < 0.5) return 1.0;
    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    // Where the camera ray meets the (sloshed) surface plane.
    float denom = rayDir.y - dot(uSlope, rayDir.xz);
    if (abs(denom) < 1e-4) return 1.0;
    float t = (uSurfaceY + uBob + dot(uSlope, cameraPosition.xz - uCenter) - cameraPosition.y) / denom;
    vec2 p = (cameraPosition + rayDir * max(t, 0.0)).xz;
    float e = 0.001;
    float h0 = ripples(p);
    vec3 n = normalize(vec3(-(ripples(p + vec2(e, 0.0)) - h0) / e - uSlope.x, 1.0,
                            -(ripples(p + vec2(0.0, e)) - h0) / e - uSlope.y));
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 halfDir = normalize(normalize(vec3(0.35, 1.0, 0.25)) - rayDir);
    vec3 lightDir = normalize(vec3(0.4, 1.0, -0.3));
    float f = 1.0 + 1.6 * (dot(n, lightDir) - dot(up, lightDir))
              + 0.5 * (pow(max(dot(n, halfDir), 0.0), 40.0) - pow(max(dot(up, halfDir), 0.0), 40.0));
    return clamp(f, 0.75, 1.35);
  }

  void main() {
    float s = surfaceHeight(vWorldPos.xz);
    if (vWorldPos.y > s) discard;
    bool hasFoam = uFoamY < uSurfaceY - 1e-5;
    bool inFoam = hasFoam && vWorldPos.y > uFoamY + (s - uSurfaceY);

    vec3 color;
    if (!gl_FrontFacing) {
      // Seen through the cut: this is the top of the liquid (or of the foam).
      color = hasFoam ? uFoam : (uLayered > 0.5 ? mix(bodyColor(uSurfaceY, uSurfaceY), uSurface, 0.45) : uSurface);
      color *= surfaceLight();
    } else if (inFoam) {
      // Little bubbles: a cheap pattern from two sines.
      float bubbles = sin(vWorldPos.x * 900.0) * sin(vWorldPos.y * 800.0 + uTime * 2.0);
      color = uFoam * (0.92 + 0.08 * bubbles);
    } else {
      color = bodyColor(vWorldPos.y, s);
      // Soft rim light on the edges, so the liquid looks round.
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float rim = pow(1.0 - abs(dot(normalize(vWorldNormal), viewDir)), 2.0);
      color += rim * 0.22;
      // Bright meniscus band just under the surface: makes the level easy to read.
      if (!hasFoam) color = mix(color, uSurface, smoothstep(s - 0.0035, s, vWorldPos.y) * 0.65);
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

// The stream: brighter in the middle, darker at the edges, so it reads as a round jet.
const streamVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;
const streamFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    float facing = abs(dot(normalize(vWorldNormal), normalize(cameraPosition - vWorldPos)));
    vec3 color = uColor * (0.72 + 0.38 * facing) + vec3(0.2) * pow(facing, 14.0);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const STREAM_SIDES = 8;
const STREAM_RINGS = 9; // 8 slices from the bottle to the surface

/** An open tube: STREAM_RINGS rings of STREAM_SIDES + 1 vertices, rewritten every frame. */
function createStreamGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const count = STREAM_RINGS * (STREAM_SIDES + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for (let j = 0; j < STREAM_RINGS; j++) {
    for (let i = 0; i <= STREAM_SIDES; i++) {
      const a = (i / STREAM_SIDES) * Math.PI * 2;
      const k = (j * (STREAM_SIDES + 1) + i) * 3;
      normals[k] = Math.cos(a);
      normals[k + 2] = Math.sin(a);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < STREAM_RINGS - 1; j++) {
    for (let i = 0; i < STREAM_SIDES; i++) {
      const a = j * (STREAM_SIDES + 1) + i;
      const b = a + STREAM_SIDES + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const position = new THREE.BufferAttribute(positions, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

const rand = (min: number, max: number): number => min + Math.random() * (max - min);

export function createLiquid(glass: Glass, colors: LiquidColors = AMBER): Liquid {
  const mesh = glass.liquidShape;
  const originalMaterial = mesh.material;

  const uniforms = {
    uSurfaceY: { value: 0 },
    uBottomY: { value: 0 },
    uFoamY: { value: 0 },
    uCenter: { value: new THREE.Vector2() },
    uSlope: { value: new THREE.Vector2() },
    uBob: { value: 0 },
    uImpact: { value: new THREE.Vector3() },
    uRing: { value: Array.from({ length: RING_SLOTS }, () => new THREE.Vector4()) },
    uRingSpeed: { value: 0.12 },
    uRingWidth: { value: 0.004 },
    uWave: { value: 0 },
    uMoving: { value: 0 },
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color() },
    uBody: { value: new THREE.Color() },
    uSurface: { value: new THREE.Color() },
    uFoam: { value: new THREE.Color(FOAM_COLOR) },
    uLayered: { value: 0 },
    uLayerTop0: { value: NO_LAYER_Y },
    uLayerTop1: { value: NO_LAYER_Y },
    uLayer0: { value: new THREE.Color() },
    uLayer1: { value: new THREE.Color() },
    uLayer2: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide, // back faces are the visible surface
  });
  mesh.material = material;
  mesh.renderOrder = RENDER_ORDER.liquid;

  // --- stream and droplets, in WORLD coordinates ----------------------------------------
  // They live under the glass root (so warmUpGlass compiles them and dispose finds them),
  // but this group cancels the root's transform every frame: liquid falls straight down
  // whatever the glass does (tilt, spin, slide).
  const fx = new THREE.Group();
  fx.name = 'POUR_FX';
  fx.matrixAutoUpdate = false;
  glass.root.add(fx);

  const streamColor = { value: new THREE.Color() };
  const streamMaterial = new THREE.ShaderMaterial({
    uniforms: { uColor: streamColor },
    vertexShader: streamVertexShader,
    fragmentShader: streamFragmentShader,
  });
  const streamGeometry = createStreamGeometry();
  const stream = new THREE.Mesh(streamGeometry, streamMaterial);
  stream.name = 'POUR_STREAM';
  stream.renderOrder = RENDER_ORDER.liquid;
  stream.frustumCulled = false; // vertices move every frame
  stream.visible = false;
  fx.add(stream);

  const dropletMaterial = new THREE.MeshBasicMaterial();
  const dropletGeometry = new THREE.SphereGeometry(1, 8, 6);
  const droplets = new THREE.InstancedMesh(dropletGeometry, dropletMaterial, DROPLETS);
  droplets.name = 'POUR_DROPLETS';
  droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  droplets.renderOrder = RENDER_ORDER.liquid;
  droplets.frustumCulled = false;
  droplets.visible = false;
  fx.add(droplets);
  const pool = createDropletPool(DROPLETS);
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < DROPLETS; i++) droplets.setMatrixAt(i, zeroMatrix); // no 1 m sphere, ever

  const topY = glass.levelToLocalY(1);
  const streamStartY = topY + STREAM_HEIGHT;

  let level = 0;
  let foam = 0;
  let layerTops: number[] = [];
  let pouring = false;
  let wave = 0;
  let time = 0;

  // Stream timeline (distances fallen from the bottle, in metres at scale 1).
  let streamActive = false;
  let sincePress = 0;
  let sinceRelease = 0;
  let frontSpeed = 0;
  let tailSpeed = 0;
  let dripsDone = DRIP_DELAYS.length;
  let contact = 0; // 0..1, the stream is touching the surface
  let splashDebt = 0;

  // Slosh: driven by how the surface centre moves in the world.
  const slosh = createSlosh();
  const lastCenter = new THREE.Vector3();
  const lastVelocity = new THREE.Vector3();
  let samples = 0; // 0: no position yet, 1: no velocity yet, 2: can measure acceleration

  const rings = uniforms.uRing.value;

  const worldPoint = new THREE.Vector3();
  const center = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scaleVector = new THREE.Vector3();
  const position = new THREE.Vector3();

  /** World height of a level, following the glass wherever it is (moved, tilted, spun). */
  function worldY(levelValue: number): number {
    return glass.root.localToWorld(worldPoint.set(0, glass.levelToLocalY(levelValue), 0)).y;
  }

  function setColors(c: LiquidColors): void {
    uniforms.uDeep.value.set(c.deep);
    uniforms.uBody.value.set(c.body);
    uniforms.uSurface.value.set(c.surface);
    streamColor.value.set(c.body);
    dropletMaterial.color.set(c.body).lerp(new THREE.Color(c.surface), 0.35);
  }
  setColors(colors);

  function setLayers(tops: readonly number[], layerColors: readonly THREE.ColorRepresentation[]): void {
    layerTops = tops.slice(0, 2);
    uniforms.uLayered.value = layerTops.length > 0 ? 1 : 0;
    const pick = (i: number): THREE.ColorRepresentation =>
      layerColors[Math.min(i, layerColors.length - 1)] ?? colors.body;
    uniforms.uLayer0.value.set(pick(0));
    uniforms.uLayer1.value.set(pick(1));
    uniforms.uLayer2.value.set(pick(layerTops.length >= 2 ? 2 : 1));
  }

  /** A ring of ripples from (x, z): replaces the weakest one if all slots are busy. */
  function addRing(x: number, z: number, height: number): void {
    let slot = rings[0]!;
    let weakest = Infinity;
    for (const ring of rings) {
      const left = ring.w * Math.exp(-RING_DECAY * (time - ring.z));
      if (left < weakest) {
        weakest = left;
        slot = ring;
      }
    }
    slot.set(x, z, time, height);
  }

  function splash(at: THREE.Vector3, strength: number): void {
    const scale = glass.root.getWorldScale(worldPoint).y;
    addRing(at.x, at.z, RING_HEIGHT * strength * scale);
    const side = Math.random() * Math.PI * 2;
    kickSlosh(slosh, Math.cos(side) * 0.9 * strength, Math.sin(side) * 0.9 * strength, -0.04 * strength * scale);
  }

  function updateStream(dt: number, spoutY: number, surfaceY: number, scale: number): void {
    const height = Math.max(spoutY - surfaceY, 1e-4) / scale; // metres at scale 1
    // The front keeps falling after a very short tap: time since the press, not while held.
    sincePress += dt;
    if (!pouring) sinceRelease += dt;

    const front = Math.min(height, fallDistance(sincePress, frontSpeed));
    const top = pouring ? 0 : Math.min(fallDistance(sinceRelease, tailSpeed), front);
    if (!pouring && top >= height) streamActive = false;

    contact = approach(contact, streamActive && front >= height ? 1 : 0, 0.05, dt);
    if (contact < 0.01) contact = 0;

    stream.visible = streamActive && front - top > 1e-4;
    if (!stream.visible) return;
    const positions = streamGeometry.getAttribute('position');
    const array = positions.array;
    for (let j = 0; j < STREAM_RINGS; j++) {
      const u = j / (STREAM_RINGS - 1);
      const fallen = top + (front - top) * u;
      let r = streamRadius(fallen, STREAM_EXIT_RADIUS, STREAM_EXIT_SPEED);
      r *= 1 + 0.07 * Math.sin(time * 40 - fallen * 120); // bulges travelling down
      if (j === STREAM_RINGS - 1 && front < height) r *= 0.6; // round head while falling
      if (j === 0 && !pouring) r *= 0.3; // pinched tail after release
      r *= scale;
      const y = spoutY - fallen * scale;
      for (let i = 0; i <= STREAM_SIDES; i++) {
        const a = (i / STREAM_SIDES) * Math.PI * 2;
        const k = (j * (STREAM_SIDES + 1) + i) * 3;
        array[k] = center.x + Math.cos(a) * r;
        array[k + 1] = y;
        array[k + 2] = center.z + Math.sin(a) * r;
      }
    }
    positions.needsUpdate = true;
  }

  function updateDroplets(dt: number, spoutY: number, surfaceY: number, scale: number, shown: number): void {
    // Drips from the bottle after release.
    while (!pouring && dripsDone < DRIP_DELAYS.length && sinceRelease >= DRIP_DELAYS[dripsDone]!) {
      spawnDroplet(pool, { x: center.x, y: spoutY, z: center.z }, { x: 0, y: -0.3 * scale, z: 0 }, DRIP_RADIUS * scale);
      dripsDone++;
    }
    // Splash droplets thrown up where the stream hits.
    splashDebt += SPLASH_PER_SECOND * contact * dt;
    while (splashDebt >= 1) {
      splashDebt -= 1;
      const a = Math.random() * Math.PI * 2;
      const out = rand(0.05, 0.22) * scale;
      spawnDroplet(
        pool,
        { x: center.x + Math.cos(a) * 0.002 * scale, y: surfaceY + 0.001 * scale, z: center.z + Math.sin(a) * 0.002 * scale },
        { x: Math.cos(a) * out, y: rand(0.25, 0.55) * scale, z: Math.sin(a) * out },
        rand(0.0009, 0.0016) * scale,
      );
    }

    const wall = glass.radiusAt(shown) * scale * 0.85;
    const flying = stepDroplets(pool, dt, surfaceY, center.x, center.z, wall, (x, z, _speed, size) => {
      addRing(x, z, RING_HEIGHT * Math.min(1, size / (DRIP_RADIUS * scale)) * 0.45 * scale);
    });
    droplets.visible = flying > 0;
    if (!droplets.visible) return;
    for (let i = 0; i < DROPLETS; i++) {
      if (pool.alive[i] === 0) {
        droplets.setMatrixAt(i, zeroMatrix);
        continue;
      }
      const size = pool.size[i]!;
      // Stretched a little along a fast fall.
      const stretch = 1 + Math.min(Math.abs(pool.vy[i]!) * 0.15, 0.6);
      matrix.compose(
        position.set(pool.x[i]!, pool.y[i]!, pool.z[i]!),
        quaternion,
        scaleVector.set(size, size * stretch, size),
      );
      droplets.setMatrixAt(i, matrix);
    }
    droplets.instanceMatrix.needsUpdate = true;
  }

  function updateSlosh(dt: number, scale: number): void {
    velocity.subVectors(center, lastCenter);
    // First frame, or placed somewhere else (not a movement): measure again from here.
    if (samples === 0 || velocity.length() > TELEPORT * scale) samples = 0;
    velocity.divideScalar(dt);
    let ax = 0;
    let az = 0;
    if (samples === 2) {
      const clampAccel = (a: number): number => Math.max(-30, Math.min(30, a));
      ax = clampAccel((velocity.x - lastVelocity.x) / dt / scale);
      az = clampAccel((velocity.z - lastVelocity.z) / dt / scale);
    }
    // A glass that arrives already moving (slide-in) is in steady state: no fake jolt.
    if (samples > 0) lastVelocity.copy(velocity);
    samples = Math.min(samples + 1, 2);
    lastCenter.copy(center);
    stepSlosh(slosh, dt, ax, az);
  }

  function update(deltaSeconds: number): void {
    const dt = Math.min(deltaSeconds, 0.1); // a hidden tab can give a huge dt: ignore it
    time += dt;

    // Residual ripples: full while pouring, then calm down smoothly to exactly 0.
    wave = pouring ? 1 : wave * Math.exp(-WAVE_FADE_PER_SECOND * dt);
    if (wave < 0.01) wave = 0;

    const shown = Math.min(Math.max(level, 0), 1);
    const surfaceLocalY = glass.levelToLocalY(shown);

    // Uniforms are in world space so the glass can be placed anywhere in the scene.
    glass.root.updateWorldMatrix(true, false);
    const scale = glass.root.getWorldScale(worldPoint).y;
    glass.root.localToWorld(center.set(0, surfaceLocalY, 0));
    const surfaceY = center.y;
    // The bottle is straight above the glass base, whatever the tilt.
    const spoutY = glass.root.localToWorld(worldPoint.set(0, 0, 0)).y + streamStartY * scale;

    if (dt > 0) updateSlosh(dt, scale);
    if (streamActive && dt > 0) {
      updateStream(dt, spoutY, surfaceY, scale);
    } else if (!streamActive) {
      stream.visible = false;
      contact = approach(contact, 0, 0.05, dt);
      if (contact < 0.01) contact = 0;
    }
    if (dt > 0) updateDroplets(dt, spoutY, surfaceY + slosh.bob.x, scale, shown);

    // Rings: forget the ones that have faded, so a calm surface is exactly flat.
    for (const ring of rings) {
      if (ring.w !== 0 && Math.abs(ring.w) * Math.exp(-RING_DECAY * (time - ring.z)) < 2e-6 * scale) ring.set(0, 0, 0, 0);
    }

    // Foam damps the ripples.
    const damp = foam > 0 ? 0.35 : 1;
    uniforms.uSurfaceY.value = surfaceY;
    uniforms.uCenter.value.set(center.x, center.z);
    uniforms.uSlope.value.set(slosh.slopeX.x, slosh.slopeZ.x);
    uniforms.uBob.value = slosh.bob.x;
    uniforms.uImpact.value.set(center.x, center.z, IMPACT_RIPPLE * contact * damp * scale);
    uniforms.uRingSpeed.value = 0.12 * scale;
    uniforms.uRingWidth.value = 0.004 * scale;
    uniforms.uWave.value = WAVE_MAX * wave * damp * scale;
    uniforms.uTime.value = time;
    uniforms.uBottomY.value = worldY(0);
    uniforms.uFoamY.value = foam > 0 ? worldY(Math.max(0, shown - foam)) : surfaceY;
    uniforms.uLayerTop0.value = layerTops[0] !== undefined ? worldY(layerTops[0]) : NO_LAYER_Y;
    uniforms.uLayerTop1.value = layerTops[1] !== undefined ? worldY(layerTops[1]) : NO_LAYER_Y;
    const ringsOn = rings.some((ring) => ring.w !== 0);
    uniforms.uMoving.value =
      contact > 0 || wave > 0 || ringsOn || slosh.slopeX.x !== 0 || slosh.slopeZ.x !== 0 || slosh.bob.x !== 0 ? 1 : 0;

    mesh.visible = level > 0;

    // Cancel the root's transform for the world-space effects (see fx above).
    fx.matrix.copy(glass.root.matrixWorld).invert();
    fx.matrixWorldNeedsUpdate = true;
  }

  return {
    get level() {
      return level;
    },
    setLevel(value: number) {
      level = Number.isFinite(value) ? value : 0;
    },
    setPouring(value: boolean) {
      if (value === pouring) return;
      pouring = value;
      // Height from the bottle to the surface now (metres at scale 1).
      const height = streamStartY - glass.levelToLocalY(Math.min(Math.max(level, 0), 1));
      if (value) {
        // A new press: a fresh stream, its front reaching the surface in STREAM_FRONT_SECONDS.
        streamActive = true;
        sincePress = 0;
        frontSpeed = launchSpeedFor(height, STREAM_FRONT_SECONDS);
        dripsDone = DRIP_DELAYS.length;
      } else {
        // Release: the tail detaches and falls, landing when the drip ends; then the drips.
        sinceRelease = 0;
        tailSpeed = launchSpeedFor(height, STREAM_TAIL_SECONDS);
        dripsDone = 0;
      }
    },
    setFoam(thickness: number) {
      foam = Math.max(0, thickness);
    },
    setLayers,
    setColors,
    splash,
    update,
    dispose() {
      mesh.material = originalMaterial;
      fx.removeFromParent();
      clearDroplets(pool);
      material.dispose();
      streamMaterial.dispose();
      streamGeometry.dispose();
      dropletMaterial.dispose();
      dropletGeometry.dispose();
      droplets.dispose();
    },
  };
}
