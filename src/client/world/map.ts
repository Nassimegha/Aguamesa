// P2 (Nassime): the island map, location pick, locked locations (brief 02 Task 4).
// Brings the whole blender/map-viewer/index.html environment into the game: gradient sky,
// animated water (reflections, foam by depth), flowing river, sun +
// shadows, fog, clouds, birds, smoke, lighthouse, pitching boats, rides, dolphin
// and whale, the droplet walking the path, mist over locked locations.
// The map shares the game renderer: on entry the counter decor is hidden and the
// renderer is set up like the viewer's; dispose() puts everything back.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameScene } from './scene';
import type { LocationId } from './location';
import { ICONS } from '../ui/icons';
import { loadPlayer, makePuff, savedOutfit, type PlayerLook } from './player';
import { createVisitMode } from './timeOfDay';
import { buildLoop, createRouteLights, shortestTrip, wrap, type RouteTrip } from './mapRoutes';

type Vec3 = [number, number, number];

interface MapMeta {
  extent: number;
  heightMin: number;
  heightRange: number;
  locations: { id: number; key: string; name: string; node: string; pin: Vec3; camTarget: Vec3; camPos: Vec3; pathIndex: number }[];
  path: Vec3[];
}

/** Display name and contract LocationId (00 §6.1), in map_meta.json location order. */
const LOCATION_IDS: Record<number, { key: LocationId; name: string }> = {
  1: { key: 'cafe', name: 'Midnight Café' },
  2: { key: 'beach', name: 'Beach Bar' },
  3: { key: 'chalet', name: 'Mountain Chalet' },
  4: { key: 'fair', name: 'Funfair' },
  5: { key: 'pirate', name: 'Pirate Ship' },
  6: { key: 'castle', name: 'Haunted Castle' },
};
const LOC_COLORS = ['#c9573f', '#2f9e95', '#5679c4', '#d79a1e', '#8a5a33', '#7c4bb8'];
const MAP_URL = '/assets/map/';

// Two viewer moods: Day (golden light, by default) and Night.
// The sun/moon button fades from one to the other, without reloading the scene.
const DAY = {
  sunDir: new THREE.Vector3(-0.62, 0.33, 0.48).normalize(),
  sun: new THREE.Color('#ffc28a'),
  sunI: 2.6,
  hemiSky: new THREE.Color('#ffdcb8'),
  hemiGround: new THREE.Color('#b68e6a'),
  hemiI: 0.95,
  zenith: new THREE.Color('#5f86cc'),
  horizon: new THREE.Color('#ffcf9f'),
  fog: 0.0011, // light: the day sea stays blue (0.0021 turned it grey from the overview)
  emissive: 1.2,
  deep: new THREE.Color('#246f8c'),
  shallow: new THREE.Color('#5fc6b9'),
  beam: 0.1,
  glow: 1.0,
  stars: 0,
};
type Preset = typeof DAY;
const GOLDEN: Preset = DAY; // the scene's starting values
const NIGHT: Preset = {
  sunDir: new THREE.Vector3(0.35, 0.6, -0.55).normalize(),
  sun: new THREE.Color('#a9bdff'),
  sunI: 0.75, // moonlight: enough to read the island from the sky (0.6 + 0.55 was a dark blur)
  hemiSky: new THREE.Color('#41558f'),
  hemiGround: new THREE.Color('#1a2133'),
  hemiI: 0.72,
  zenith: new THREE.Color('#0a1330'),
  horizon: new THREE.Color('#2c3c69'),
  fog: 0.0019,
  emissive: 2.4,
  deep: new THREE.Color('#0c2a44'),
  shallow: new THREE.Color('#1d5a6a'),
  beam: 0.42,
  glow: 0.3,
  stars: 1,
};
const AMBER = 0xffb45a;

const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }`;

const WATER_SHADER = {
  name: 'IslandWater',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uHeight: { value: null as THREE.Texture | null },
    uExtent: { value: 240 },
    uHmin: { value: -8 },
    uHrange: { value: 12 },
    uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0.003 },
    uNight: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
    void main(){ vUv = textureMatrix * vec4(position,1.0); vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `
    uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vWorld;
    uniform float uTime, uExtent, uHmin, uHrange, uFogDensity, uNight; uniform sampler2D uHeight;
    uniform vec3 uSunDir, uSunColor, uDeep, uShallow, uFogColor;
    ${NOISE}
    float waves(vec2 p){
      float t = uTime;
      float h = vnoise(p*0.11 + vec2(t*0.04, t*0.025));
      h += 0.5*vnoise(p*0.27 - vec2(t*0.06, -t*0.035));
      h += 0.25*vnoise(p*0.75 + vec2(t*0.11, t*0.09));
      h += 0.12*vnoise(p*1.9 - vec2(t*0.2, t*0.13));
      h += 0.35*sin(p.x*0.07 + p.y*0.045 + t*0.7);
      return h;
    }
    void main(){
      vec3 toCam = cameraPosition - vWorld; float dist = length(toCam); vec3 V = toCam/dist;
      vec2 p = vWorld.xz;
      float e = 0.3;
      float k = mix(0.9, 0.18, smoothstep(25.0, 380.0, dist));
      float h0 = waves(p), hx = waves(p+vec2(e,0.)), hz = waves(p+vec2(0.,e));
      vec3 n = normalize(vec3(-(hx-h0)/e*k, 1.0, -(hz-h0)/e*k));
      vec2 huv = vec2((p.x + uExtent)/(2.0*uExtent), (-p.y + uExtent)/(2.0*uExtent));
      float th = uHmin;
      if (huv.x > 0.0 && huv.x < 1.0 && huv.y > 0.0 && huv.y < 1.0) th = uHmin + texture2D(uHeight, huv).r * uHrange;
      float depth = max(-th, 0.0);
      vec2 ruv = vUv.xy / vUv.w + n.xz * 0.035;
      vec3 refl = texture2D(tDiffuse, ruv).rgb;
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
      fres = clamp(fres * 0.95 + 0.06, 0.0, 0.72);
      vec3 water = mix(uShallow, uDeep, smoothstep(0.0, 5.5, depth));
      float sh = vnoise(p*0.55 + uTime*0.35) * vnoise(p*0.8 - uTime*0.27);
      water += uShallow * sh * 0.35 * (1.0 - smoothstep(0.0, 3.0, depth));
      vec3 col = mix(water, refl, fres);
      vec3 R = reflect(-normalize(uSunDir), n);
      col += uSunColor * pow(max(dot(R, V), 0.0), mix(220.0, 700.0, uNight)) * mix(3.0, 1.2, uNight); // a small, calm moon path at night
      float fn = vnoise(p*1.3 + vec2(uTime*0.25, -uTime*0.18));
      float shore = 1.0 - smoothstep(0.0, 0.35 + 0.3*fn, depth);
      float band = smoothstep(0.78, 1.0, sin(depth*4.5 - uTime*1.5 + fn*2.5)*0.5+0.5) * (1.0 - smoothstep(0.25, 1.9, depth));
      float foam = clamp(shore*0.95 + band*0.75*smoothstep(0.25, 0.6, fn), 0.0, 1.0);
      col = mix(col, vec3(mix(1.0, 0.55, uNight)), foam * 0.9);
      float alpha = mix(0.55, 1.0, smoothstep(0.0, 4.0, depth));
      alpha = max(alpha, foam);
      float ff = 1.0 - exp(-uFogDensity*uFogDensity*dist*dist);
      col = mix(col, uFogColor, ff);
      alpha = mix(alpha, 1.0, ff);
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export interface GameMap {
  readonly island: THREE.Object3D;
  dispose(): void;
}

interface MapLocation {
  id: number;
  key: LocationId;
  locked: boolean;
  pin: THREE.Vector3;
  camTarget: THREE.Vector3;
  camPos: THREE.Vector3;
  /** the building itself (its root node): what the player faces when going in */
  center: THREE.Vector3;
  pathIndex: number;
  meshes: THREE.Mesh[];
  fog: THREE.Group;
  el: HTMLButtonElement;
  size?: { w: number; h: number };
  lift?: number;
  stem?: HTMLElement | undefined;
}

/** Last value written per pin element and style property: the DOM is only touched on change. */
const pinStyles = new WeakMap<HTMLElement, Map<string, string>>();
function setPinStyle(el: HTMLElement, prop: 'display' | 'opacity' | 'height' | 'transform' | 'zIndex', value: string): void {
  let last = pinStyles.get(el);
  if (!last) {
    last = new Map();
    pinStyles.set(el, last);
  }
  if (last.get(prop) === value) return;
  last.set(prop, value);
  el.style[prop] = value;
}

function softTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBird(color: number, size: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, flatShading: true });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.18 * size, 1.0 * size, 4), mat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  for (const s of [1, -1]) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35 * size, 0, 0, 0.3 * size, s * 1.4 * size, 0, -0.1 * size], 3));
    wg.computeVertexNormals();
    const w = new THREE.Mesh(wg, mat);
    w.userData.s = s;
    g.add(w);
  }
  return g;
}

/** Terrain height from heightmap.png on the CPU (bilinear), and a cheap line-of-sight test. */
export interface HeightSampler {
  height(x: number, z: number): number;
  /** True if the terrain rises above the straight segment from `a` to `b` (ends excluded). */
  blocks(a: THREE.Vector3, b: THREE.Vector3): boolean;
}

/**
 * Rasterises the terrain meshes once into a height grid (top surface, max y per cell).
 * heightmap.png can't be used for this: it stops at +4 m (it only serves the sea's depth).
 * ~60 000 triangles → a few tens of ms at load, then every query is two array reads.
 */
export function heightSampler(terrain: THREE.Object3D, half = 120, N = 320): HeightSampler {
  const grid = new Float32Array(N * N).fill(-8);
  const cell = (2 * half) / N;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  terrain.updateMatrixWorld(true);
  terrain.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = o.geometry.getAttribute('position');
    if (!pos) return;
    const idx = o.geometry.getIndex();
    const count = idx ? idx.count : pos.count;
    const m = o.matrixWorld;
    for (let t = 0; t < count; t += 3) {
      const i0 = idx ? idx.getX(t) : t;
      const i1 = idx ? idx.getX(t + 1) : t + 1;
      const i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m);
      const gx0 = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) + half) / cell));
      const gx1 = Math.min(N - 1, Math.ceil((Math.max(a.x, b.x, c.x) + half) / cell));
      const gz0 = Math.max(0, Math.floor((Math.min(a.z, b.z, c.z) + half) / cell));
      const gz1 = Math.min(N - 1, Math.ceil((Math.max(a.z, b.z, c.z) + half) / cell));
      const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(det) < 1e-9) continue;
      for (let gz = gz0; gz <= gz1; gz++) {
        const z = gz * cell - half;
        for (let gx = gx0; gx <= gx1; gx++) {
          const x = gx * cell - half;
          const w0 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det;
          const w1 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
          const w2 = 1 - w0 - w1;
          if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
          const y = w0 * a.y + w1 * b.y + w2 * c.y;
          const k = gz * N + gx;
          if (y > grid[k]!) grid[k] = y;
        }
      }
    }
  });
  const at = (gx: number, gz: number): number => grid[Math.min(N - 1, Math.max(0, gz)) * N + Math.min(N - 1, Math.max(0, gx))]!;
  function height(x: number, z: number): number {
    const u = (x + half) / cell;
    const v = (z + half) / cell;
    if (u < 0 || v < 0 || u > N - 1 || v > N - 1) return -8;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
  }
  function blocks(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const steps = 28;
    for (let k = 2; k < steps - 1; k++) {
      const t = k / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      if (height(x, z) > y + 0.4) return true;
    }
    return false;
  }
  return { height, blocks };
}

/**
 * Layer 1 = drawn in the picture but not in the sea reflection (birds, clouds, smoke, mist,
 * halos, the player). The reflection pass draws the whole scene a second time; small moving
 * things are invisible in it anyway, so this halves their draw calls.
 */
const NO_REFLECTION = 1;
function skyOnly(o: THREE.Object3D): void {
  o.traverse((c) => c.layers.set(NO_REFLECTION));
}

const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Small label under a pin's name ("Free play", "🔥 Tonight's Shift"); `real` highlights the pin. */
export type MapPinTags = Partial<Record<LocationId, { label: string; real?: boolean }>>;

export type MapOptions = {
  /** The player's character (chosen once, kept in the server profile). */
  look?: PlayerLook;
  /** The player's chosen name, in a small tag above their head (textContent only). */
  name?: string | undefined;
  /** The place the player just left: they start there and change into its outfit. */
  from?: LocationId | null;
  /** The player set off toward this place (a good moment to download it). */
  onHeading?: (id: LocationId) => void;
  /** Player mode: the line under a locked place's name ("🔒 15★ at the Midnight Café · 7/15"). */
  lockedLabel?: (id: LocationId) => string;
  /** Player mode: a locked place was tapped (it never enters). */
  onLockedTap?: (id: LocationId) => void;
  /** A small corner badge, e.g. "⚖️ Judge mode". */
  badge?: string | undefined;
};

/** The player's height on the map, in map units (a door is ~2.5). */
const PLAYER_HEIGHT = 2.6;
/** Travel speeds (map units / s) and the longest trip shown in full before a short cut. */
const WALK_SPEED = 2.2;
const RUN_SPEED = 6.2;
const MAX_TRIP_SECONDS = 3.2;
const SHORTCUT_LAST = 16;
/** Ground points around a place (sideways, toward the camera) that its close view must see. */
/** Directions (around the island) the overview cameras look from, wide screen and phone: no clouds there. */
const CAMERA_AZIMUTHS = [Math.atan2(165, -30), Math.atan2(40, -180)];
const VIEW_PROBES: [number, number][] = [[0, 0], [-7, 0], [7, 0], [-4, 6], [4, 6], [0, 9]];

/** The Day/Night button's choice, kept for this visit (one page load); see timeOfDay.ts. */
const visitMode = createVisitMode();

export async function loadMap(
  game: GameScene,
  unlockedLocations: ReadonlySet<LocationId>,
  onEnter: (id: LocationId) => void,
  tags: MapPinTags = {},
  opts: MapOptions = {},
): Promise<GameMap> {
  const { scene, camera, renderer } = game;
  const mobile = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;

  const [island, meta, heightTex, hero] = await Promise.all([
    game.loadGLB('/assets/models/island.glb'),
    fetch(`${MAP_URL}map_meta.json`).then((r) => r.json() as Promise<MapMeta>),
    new THREE.TextureLoader().loadAsync(`${MAP_URL}heightmap.png`),
    // the player wears the outfit of the last place they left (saved on this device)
    loadPlayer(game, opts.look ?? 'woman', PLAYER_HEIGHT, { outfit: savedOutfit(), outlineWidth: 0.045, layer: NO_REFLECTION }),
  ]);

  // --- stow the counter and set the renderer up like the viewer ---------------
  const hidden: THREE.Object3D[] = [];
  for (const child of scene.children) {
    if (child.visible) {
      child.visible = false;
      hidden.push(child);
    }
  }
  const saved = {
    toneMapping: renderer.toneMapping,
    exposure: renderer.toneMappingExposure,
    shadows: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type,
    fog: scene.fog,
    background: scene.background,
    environment: scene.environment,
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
    shadowAuto: renderer.shadowMap.autoUpdate,
    pixelRatio: renderer.getPixelRatio(),
  };
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  // The island is still (only boats, wheels and the player move, and none of them casts a
  // real shadow), so the shadow map is drawn once, and again only while the sun moves.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // The map draws the island up to 3 times per frame (shadow, sea reflection, picture):
  // on phones, 1.5 pixel ratio is plenty for a view from the sky.
  if (mobile && saved.pixelRatio > 1.5) renderer.setPixelRatio(1.5);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap n'existe plus en three r187
  scene.background = null;
  scene.environment = null;
  scene.fog = new THREE.FogExp2(GOLDEN.horizon.getHex(), GOLDEN.fog);
  camera.fov = mobile ? 55 : 45;
  camera.near = 0.5;
  camera.far = 5000;
  camera.updateProjectionMatrix();

  const added: THREE.Object3D[] = [];
  const add = <T extends THREE.Object3D>(o: T): T => {
    scene.add(o);
    added.push(o);
    return o;
  };

  // --- lights ----------------------------------------------------------------
  const hemi = add(new THREE.HemisphereLight(GOLDEN.hemiSky, GOLDEN.hemiGround, GOLDEN.hemiI));
  void hemi;
  const sun = new THREE.DirectionalLight(GOLDEN.sun, GOLDEN.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 10, far: 400 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.6;
  sun.position.copy(GOLDEN.sunDir).multiplyScalar(180);
  add(sun);
  add(sun.target);

  // --- ciel ----------------------------------------------------------------------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: GOLDEN.zenith.clone() },
      uHorizon: { value: GOLDEN.horizon.clone() },
      uSunDir: { value: GOLDEN.sunDir.clone() },
      uSunColor: { value: GOLDEN.sun.clone() },
      uStars: { value: GOLDEN.stars },
      uGlow: { value: GOLDEN.glow },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 uZenith,uHorizon,uSunDir,uSunColor; uniform float uStars,uGlow; varying vec3 vDir;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 c = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.65, y), 0.75));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        c += uSunColor * (pow(s, 900.0) * 4.0 + pow(s, 10.0) * 0.28 * uGlow);
        if (uStars > 0.0) { vec3 q = floor(d * 260.0); float st = step(0.9975, h3(q)); c += vec3(st) * uStars * smoothstep(0.02, 0.25, y) * (0.6 + 0.4*h3(q+1.0)); }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), skyMat));
  sky.frustumCulled = false;
  sky.renderOrder = -10;

  // --- eau -----------------------------------------------------------------------
  heightTex.colorSpace = THREE.NoColorSpace;
  heightTex.wrapS = heightTex.wrapT = THREE.ClampToEdgeWrapping;
  const reflScale = mobile ? 0.35 : 0.5;
  const water = add(
    new Reflector(new THREE.PlaneGeometry(6000, 6000), {
      shader: WATER_SHADER,
      clipBias: 0.003,
      textureWidth: innerWidth * renderer.getPixelRatio() * reflScale,
      textureHeight: innerHeight * renderer.getPixelRatio() * reflScale,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  // the picture sees layers 0 + 1, the sea reflection only layer 0 (see skyOnly)
  camera.layers.enable(NO_REFLECTION);
  water.getReflectionCamera(camera).layers.set(0);
  const waterMat = water.material as THREE.ShaderMaterial;
  waterMat.transparent = true;
  water.renderOrder = 1;
  const WU = waterMat.uniforms as typeof WATER_SHADER.uniforms;
  WU.uHeight.value = heightTex;
  WU.uExtent.value = meta.extent;
  WU.uHmin.value = meta.heightMin;
  WU.uHrange.value = meta.heightRange;
  WU.uSunDir.value.copy(GOLDEN.sunDir);
  WU.uSunColor.value.copy(GOLDEN.sun).multiplyScalar(GOLDEN.sunI / 2.6);
  WU.uDeep.value.copy(GOLDEN.deep);
  WU.uShallow.value.copy(GOLDEN.shallow);
  WU.uFogColor.value.copy(GOLDEN.horizon);
  WU.uFogDensity.value = GOLDEN.fog;
  WU.uNight.value = GOLDEN.stars;

  // --- the island -----------------------------------------------------------------------
  add(island);
  const glowMats = new Set<THREE.MeshStandardMaterial>();
  island.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    m.flatShading = true;
    m.needsUpdate = true;
    if (m.emissive && m.emissive.getHex() !== 0) {
      m.userData.baseEmissive = Math.min(m.emissiveIntensity, 1.2);
      glowMats.add(m);
      m.emissiveIntensity = m.userData.baseEmissive * GOLDEN.emissive;
    } else {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const named = (n: string): THREE.Object3D | undefined => island.getObjectByName(n);

  // Terrain height on the CPU, built once from the terrain meshes. Used to hide pins behind
  // hills and to plant lamps and the player on the ground, instead of raycasting the 90 000
  // triangles of the island every 12 frames (that was ~25 % of the map's CPU time).
  const terrainRoot = named('Island_Base_mesh');
  const terrain = terrainRoot ? heightSampler(terrainRoot) : { height: (): number => 0, blocks: (): boolean => false };

  // flowing river
  const riverMat = new THREE.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    fog: false,
    uniforms: { uTime: { value: 0 }, uFogColor: WU.uFogColor, uFogDensity: WU.uFogDensity, uNight: WU.uNight },
    vertexShader: `varying vec2 vUv; varying vec3 vCol; varying vec3 vWorld;
      void main(){ vUv = uv; vCol = color; vec4 w = modelMatrix*vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime, uFogDensity, uNight; uniform vec3 uFogColor; varying vec2 vUv; varying vec3 vCol; varying vec3 vWorld;
      ${NOISE}
      void main(){
        float f = vnoise(vec2(vUv.x*3.0, vUv.y*6.0 - uTime*2.2)) * vnoise(vec2(vUv.x*7.0+3.0, vUv.y*14.0 - uTime*3.1));
        float edge = smoothstep(0.32, 0.0, min(vUv.x, 1.0 - vUv.x));
        vec3 c = vCol * mix(1.0, 0.45, uNight) + smoothstep(0.25, 0.55, f + edge*0.4) * 0.55 * mix(1.0, 0.5, uNight);
        float dist = length(cameraPosition - vWorld);
        c = mix(c, uFogColor, 1.0 - exp(-uFogDensity*uFogDensity*dist*dist));
        gl_FragColor = vec4(c, 0.88);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  named('River')?.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = riverMat;
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  // --- locations: pins, locking, mist -------------------------------------
  const soft = softTexture();
  const lockedCache = new Map<THREE.Material, THREE.Material>();
  const lockedVariant = (m: THREE.Material): THREE.Material => {
    const cached = lockedCache.get(m);
    if (cached) return cached;
    const lm = m.clone() as THREE.MeshStandardMaterial;
    lm.emissiveIntensity = 0;
    lm.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(vec3(lum) * vec3(0.88, 0.9, 0.97), vec3(0.55, 0.57, 0.63), 0.4);`,
      );
    };
    lm.customProgramCacheKey = () => 'locked';
    lockedCache.set(m, lm);
    return lm;
  };

  const overlay = document.createElement('div');
  overlay.className = 'map-pins';
  document.body.appendChild(overlay);
  // The player's name tag, above the head (inside the pins overlay: removed with it)
  let heroTag: HTMLDivElement | null = null;
  if (opts.name) {
    heroTag = document.createElement('div');
    heroTag.className = 'map-hero-name';
    heroTag.textContent = opts.name;
    overlay.appendChild(heroTag);
  }
  const heroHead = new THREE.Vector3();
  if (opts.badge) {
    const badge = document.createElement('div');
    badge.className = 'mode-badge mode-badge--map';
    badge.textContent = opts.badge;
    overlay.appendChild(badge);
  }

  const portrait = (): number => THREE.MathUtils.clamp(0.75 / camera.aspect, 1, 1.9);
  const worldOf = (name: string, fallback: Vec3): THREE.Vector3 => {
    const o = named(name);
    return o ? o.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(...fallback);
  };

  let flight: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; t: number; dur: number; then?: () => void } | null = null;
  const path = meta.path.map((p) => new THREE.Vector3(...p));
  // The routes: the island path closed into a loop (short cut Castle ↔ Café), with its lamps.
  const loop = buildLoop(path, terrain);
  const routes = createRouteLights(loop, soft, NO_REFLECTION);
  for (const o of routes.objects) add(o);
  const locS = (pathIndex: number): number => loop.cum[Math.min(pathIndex, loop.cum.length - 1)] ?? 0;
  /**
   * Where the player stops for a place: the point of the path near it that is the closest to a
   * spot 7 m in front of the place, toward its camera. So they wait in view, not behind a roof.
   */
  const arrivalCache = new Map<number, number>();
  const arrivalS = (loc: { id: number; pathIndex: number; camTarget: THREE.Vector3; camPos: THREE.Vector3 }): number => {
    const hit = arrivalCache.get(loc.id);
    if (hit !== undefined) return hit;
    const base = locS(loc.pathIndex);
    const front = loc.camPos.clone().sub(loc.camTarget).setY(0).normalize().multiplyScalar(7).add(loc.camTarget);
    let best = base;
    let bestD = Infinity;
    const q = new THREE.Vector3();
    for (let ds = -14; ds <= 14; ds += 0.5) {
      loop.at(base + ds, q);
      const d = (q.x - front.x) ** 2 + (q.z - front.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = wrap(base + ds, loop.length);
      }
    }
    arrivalCache.set(loc.id, best);
    return best;
  };
  // where the player is on the loop, and the trip in progress
  let walkerS = 0;
  type Trip = {
    pts: THREE.Vector3[];
    cum: number[];
    total: number;
    done: number;
    speed: number;
    mode: 'walk' | 'run';
    route: RouteTrip;
    target: number;
    /** distance along the polyline where the loop part starts */
    pathStart: number;
    shortcut: boolean;
    puffed: boolean;
  };
  let trip: Trip | null = null;
  let lastTripDone = 0;
  let arrived = true;
  let entering = false;
  let disposed = false;
  const puffs: ((dt: number) => boolean)[] = [];
  let selected: MapLocation | null = null;
  const warmLights: { light: THREE.PointLight; halo: THREE.Sprite }[] = [];

  const locations: MapLocation[] = [];
  for (const L of meta.locations) {
    const info = LOCATION_IDS[L.id];
    if (!info) continue;
    const locked = !unlockedLocations.has(info.key);
    const meshes: THREE.Mesh[] = [];
    named(L.node)?.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.userData.origMat = o.material;
        meshes.push(o);
        if (locked) o.material = lockedVariant(o.material as THREE.Material);
      }
    });

    const camTarget = worldOf(`CAMT_${L.id}`, L.camTarget);
    // amber light from the location's windows / lanterns, against the indigo sea
    const warm = add(new THREE.PointLight(AMBER, 0, 28, 1.6));
    warm.position.copy(camTarget).add(new THREE.Vector3(0, 3, 0));
    const halo = add(
      new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: AMBER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })),
    );
    warmLights.push({ light: warm, halo });
    halo.position.copy(warm.position);
    halo.scale.setScalar(12);
    const fog = add(new THREE.Group());
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: soft, color: 0xc9cdd6, transparent: true, opacity: locked ? 0.55 : 0, depthWrite: false, fog: true }),
      );
      const a = (i / 9) * Math.PI * 2;
      const r = 4 + Math.random() * 7;
      s.position.set(Math.cos(a) * r, 2 + Math.random() * 5, Math.sin(a) * r);
      s.scale.setScalar(10 + Math.random() * 8);
      s.userData.phase = Math.random() * 6.28;
      fog.add(s);
    }
    fog.position.copy(camTarget).add(new THREE.Vector3(0, -2, 0));
    skyOnly(fog);
    skyOnly(halo);
    fog.visible = locked;

    const el = document.createElement('button');
    const tag = tags[info.key];
    el.className = `map-pin${locked ? ' map-pin--locked' : ''}${tag?.real ? ' map-pin--real' : ''}`;
    if (!locked) el.style.setProperty('--c', LOC_COLORS[L.id - 1] ?? '#e0703c');
    el.innerHTML = locked
      ? `<span class="map-pin__badge"><span class="map-pin__num">${ICONS.lock}</span><span class="map-pin__name">${info.name}<small>Coming soon</small></span></span><span class="map-pin__stem"></span><span class="map-pin__dot"></span>`
      : `<span class="map-pin__badge"><span class="map-pin__num">${L.id}</span><span class="map-pin__name" data-name>${info.name}${
          tag ? `<small>${tag.label}</small>` : ''
        }</span></span><span class="map-pin__stem"></span><span class="map-pin__dot"></span>`;
    const lockedText = locked ? opts.lockedLabel?.(info.key) : undefined;
    if (lockedText) {
      // text only (built from place names and numbers, but never as HTML)
      const small = el.querySelector('small');
      if (small) small.textContent = lockedText;
    }
    // a locked pin stays tappable when the caller explains the rule on tap
    el.disabled = locked && !opts.onLockedTap;
    el.setAttribute('aria-label', lockedText ? `${info.name}, locked: ${lockedText}` : info.name);
    if (locked && opts.onLockedTap) {
      const onTap = opts.onLockedTap;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onTap(info.key);
      });
    }
    overlay.appendChild(el);

    const loc: MapLocation = {
      id: L.id,
      key: info.key,
      locked,
      pin: worldOf(`PIN_${L.id}`, L.pin),
      camTarget,
      camPos: worldOf(`CAMP_${L.id}`, L.camPos),
      center: worldOf(L.node, L.camTarget),
      pathIndex: L.pathIndex,
      meshes,
      fog,
      el,
    };
    if (!locked) {
      // 1st tap: the camera flies to the location and the pin becomes "Enter".
      // 2nd tap (on "Enter"): enter the location.
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (selected === loc && !flight) {
          enterPlace(loc);
          return;
        }
        if (entering) return;
        select(null);
        goTo(loc, () => select(loc));
      });
    }
    locations.push(loc);
  }
  // The picked pin becomes "Enter ▸"; its content (name + tag) is kept to restore it.
  let savedLabel = '';
  function select(loc: MapLocation | null): void {
    if (selected) {
      selected.el.classList.remove('map-pin--selected');
      const n = selected.el.querySelector('[data-name]');
      if (n) n.innerHTML = savedLabel;
    }
    selected = loc;
    if (loc) {
      loc.el.classList.add('map-pin--selected');
      const n = loc.el.querySelector('[data-name]');
      if (n) {
        savedLabel = n.innerHTML;
        n.textContent = 'Enter ▸';
      }
    }
  }
  // The player starts at the place they just left (or the last one they visited).
  const startLoc =
    locations.find((l) => l.key === opts.from) ?? locations.find((l) => l.key === hero.outfit) ?? locations[0];
  walkerS = startLoc ? arrivalS(startLoc) : 0;
  add(hero.root);
  island.updateMatrixWorld(true);

  /**
   * Where the player waits at a place: off the path, a few metres in front of it toward its
   * camera, on dry ground, with nothing (terrain or the place's own walls and roofs) between
   * the camera and the player. Computed once per place.
   */
  const standCache = new Map<number, THREE.Vector3>();
  const sight = new THREE.Raycaster();
  /**
   * A place may define its own door in build_map.py: DOOR_<id> (where the player waits) and
   * DOORWAY_<id>_<k> (the walk from the path to it, around the building). The Chalet does: its
   * door faces the sea while the path runs behind it, on the mountain side.
   */
  const doors = new Map<number, { door: THREE.Vector3; way: THREE.Vector3[] } | null>();
  function doorOf(loc: MapLocation): { door: THREE.Vector3; way: THREE.Vector3[] } | null {
    if (doors.has(loc.id)) return doors.get(loc.id) ?? null;
    const d = named(`DOOR_${loc.id}`);
    const way: THREE.Vector3[] = [];
    for (let k = 0; ; k++) {
      const w = named(`DOORWAY_${loc.id}_${k}`);
      if (!w) break;
      way.push(w.getWorldPosition(new THREE.Vector3()));
    }
    const found = d ? { door: d.getWorldPosition(new THREE.Vector3()), way } : null;
    doors.set(loc.id, found);
    return found;
  }
  /** The place the player is standing at (its door way is walked back when leaving). */
  let standingAt: MapLocation | null = null;

  function standSpot(loc: MapLocation): THREE.Vector3 {
    const hit = standCache.get(loc.id);
    if (hit) return hit;
    const own = doorOf(loc);
    if (own) {
      standCache.set(loc.id, own.door);
      return own.door;
    }
    const eye = closeView(loc);
    const toCam = eye.clone().sub(loc.camTarget).setY(0).normalize();
    const head = new THREE.Vector3();
    let spot: THREE.Vector3 | null = null;
    for (const d of [6, 7.5, 9, 10.5, 12, 14]) {
      const p = loc.camTarget.clone().addScaledVector(toCam, d);
      p.y = terrain.height(p.x, p.z);
      if (p.y < 0.35) continue; // water or wet sand
      head.copy(p).y += PLAYER_HEIGHT * 0.6;
      if (terrain.blocks(eye, head)) continue;
      const dir = head.clone().sub(eye);
      sight.set(eye, dir.clone().normalize());
      sight.far = dir.length() - 0.3;
      if (sight.intersectObjects(loc.meshes, false).length > 0) continue;
      spot = p;
      break;
    }
    const result = spot ?? loop.at(arrivalS(loc));
    standCache.set(loc.id, result);
    return result;
  }
  hero.root.position.copy(startLoc ? standSpot(startLoc) : loop.at(walkerS));
  standingAt = startLoc ?? null;
  const heroLight = add(new THREE.PointLight(AMBER, 0, 13, 1.6)); // the ONE real light of the routes

  /** Tap "Enter": the player turns to the door, hops in, then the place opens. */
  function enterPlace(loc: MapLocation): void {
    if (entering) return;
    entering = true;
    const p = hero.root.position;
    hero.face(loc.center.x - p.x, loc.center.z - p.z);
    void hero.playOnce('enter', 'enter');
    window.setTimeout(() => {
      if (!disposed) onEnter(loc.key);
    }, 620);
  }

  /**
   * Sends the player to `loc`: back onto the path, along the shorter way round the loop
   * (lighting it), then off the path to the place's waiting spot. One polyline, walked at a
   * constant speed.
   */
  function startTrip(loc: MapLocation): void {
    opts.onHeading?.(loc.key);
    const target = arrivalS(loc);
    const route = shortestTrip(loop, walkerS, target);
    const pts = [hero.root.position.clone()];
    // leaving a place with its own door way: walk it back first (never through the walls)
    const leaving = standingAt && standingAt !== loc ? doorOf(standingAt) : null;
    if (leaving) for (let i = leaving.way.length - 1; i >= 0; i--) pts.push(leaving.way[i]!.clone());
    const firstPath = pts.length;
    const n = Math.max(1, Math.ceil(route.distance / 1.2));
    for (let i = 0; i <= n; i++) pts.push(loop.at(route.from + (route.dir * route.distance * i) / n));
    const own = doorOf(loc);
    if (own) for (const w of own.way) pts.push(w.clone());
    pts.push(standSpot(loc).clone());
    standingAt = loc;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
    const total = cum[cum.length - 1]!;
    if (total < 0.6) {
      void hero.playOnce('wave');
      return;
    }
    const mode = total > 9 ? 'run' : 'walk';
    const speed = mode === 'run' ? RUN_SPEED : WALK_SPEED;
    trip = {
      pts, cum, total, done: 0, speed, mode, route, target,
      pathStart: cum[firstPath]!, shortcut: total / speed > MAX_TRIP_SECONDS, puffed: false,
    };
    arrived = false;
    routes.startTrip(route);
    hero.play(mode, 0.2);
  }
  /** Point and direction at distance `d` along the trip's polyline. */
  function tripAt(t: Trip, d: number, out: THREE.Vector3, dirOut: THREE.Vector3): void {
    let i = 1;
    while (i < t.cum.length - 1 && t.cum[i]! < d) i++;
    const a = t.pts[i - 1]!;
    const b = t.pts[i]!;
    const len = t.cum[i]! - t.cum[i - 1]!;
    out.lerpVectors(a, b, len > 1e-6 ? (d - t.cum[i - 1]!) / len : 1);
    dirOut.subVectors(b, a).setY(0);
  }

  // --- animated island objects --------------------------------------------------------
  const bobbers: { o: THREE.Object3D; y: number; q: THREE.Quaternion; ph: number; amp: number; roll: number }[] = [];
  for (const n of ['PirateShip', 'Rowboat', 'Buoy_1', 'Buoy_2', 'Buoy_3', 'Buoy_4', 'Buoy_5', 'Buoy_6']) {
    const o = named(n);
    if (o) {
      const ship = n === 'PirateShip';
      bobbers.push({ o, y: o.position.y, q: o.quaternion.clone(), ph: Math.random() * 6.28, amp: ship ? 0.16 : 0.12, roll: ship ? 0.035 : 0.09 });
    }
  }
  const wheel = named('FerrisWheel');
  const carousel = named('Carousel');
  const dolphin = named('Dolphin');
  const whale = named('WhaleTail');
  if (dolphin) dolphin.visible = false;
  if (whale) whale.visible = false;

  // The island is still: its hundreds of nodes don't need their matrices rebuilt every frame
  // (updateMatrixWorld was ~8 % of a close view's CPU). Freeze them, except what moves.
  island.updateMatrixWorld(true);
  island.traverse((o) => {
    o.matrixAutoUpdate = false;
  });
  for (const o of [wheel, carousel, dolphin, whale, ...bobbers.map((b) => b.o)]) {
    o?.traverse((c) => {
      c.matrixAutoUpdate = true;
    });
  }

  // smoke from the Chalet chimney
  const smoke: THREE.Sprite[] = [];
  const smokeAnchor = named('SMOKE_3');
  if (smokeAnchor) {
    const base = smokeAnchor.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 16; i++) {
      const s = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xf2f0ee, transparent: true, depthWrite: false })));
      s.userData = { t: i / 16, base };
      skyOnly(s);
      smoke.push(s);
    }
  }

  // faisceau du phare
  const beam = add(new THREE.Group());
  const beamMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: 0xfff0b8,
    transparent: true,
    opacity: GOLDEN.beam,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  const lamp = named('LIGHTHOUSE_LAMP');
  if (lamp) {
    lamp.getWorldPosition(beam.position);
    for (const s of [1, -1]) {
      const g = new THREE.ConeGeometry(7, 90, 20, 6, true);
      g.translate(0, -45, 0);
      const pa = g.attributes.position!;
      const col: number[] = [];
      for (let k = 0; k < pa.count; k++) {
        const f = Math.pow(Math.max(0, 1 + pa.getY(k) / 90), 1.6);
        col.push(f, f, f);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.rotateZ((s * Math.PI) / 2);
      beam.add(new THREE.Mesh(g, beamMat));
    }
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: soft, color: 0xffe7a0, transparent: true, opacity: 0.3 + GOLDEN.beam * 1.6, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.scale.setScalar(9);
    beam.add(glow);
    beam.userData.glow = glow;
  }

  // gulls and bats
  const birds: THREE.Group[] = [];
  /**
   * Small things only worth drawing from close up (bats, the ghost, the player's outline): from
   * the sky view they're a few pixels, and each costs draw calls. Hidden when the camera is far.
   */
  const nearOnly: THREE.Object3D[] = [];
  for (let i = 0; i < (mobile ? 5 : 9); i++) {
    const b = add(makeBird(0xf7f7f2, 1.2));
    skyOnly(b);
    b.userData = {
      r: 25 + Math.random() * 40, h: 22 + Math.random() * 16, sp: 0.12 + Math.random() * 0.1, ph: Math.random() * 6.28,
      cx: (Math.random() - 0.5) * 30, cz: (Math.random() - 0.5) * 30, flap: 5 + Math.random() * 2,
    };
    birds.push(b);
  }
  const batAnchor = named('BATS_6');
  if (batAnchor) {
    const bp = batAnchor.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 8; i++) {
      const b = add(makeBird(0x2a2033, 0.45));
      skyOnly(b);
      b.userData = {
        r: 4 + Math.random() * 6, h: bp.y + (Math.random() - 0.5) * 4, sp: 0.6 + Math.random() * 0.5, ph: Math.random() * 6.28,
        cx: bp.x, cz: bp.z, flap: 14 + Math.random() * 5,
      };
      birds.push(b);
      nearOnly.push(b);
    }
  }

  // Haunted Castle: a little ghost drifts around the towers, fading in and out
  const castle = locations.find((l) => l.key === 'castle');
  const ghost = add(new THREE.Group());
  {
    const sheet = new THREE.MeshBasicMaterial({ color: 0xf4f1ff, transparent: true, opacity: 0.75, depthWrite: false, fog: true });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), sheet);
    head.position.y = 1.2;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 1.4, 14, 1, true), sheet);
    body.position.y = 0.55;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e1a2a, transparent: true, opacity: 0.9 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), eyeMat);
      eye.position.set(s * 0.3, 1.35, 0.78);
      eye.scale.set(1, 1.4, 0.5);
      ghost.add(eye);
    }
    ghost.add(head, body);
    skyOnly(ghost);
    ghost.visible = !!castle && !castle.locked;
    if (ghost.visible) nearOnly.push(ghost);
  }
  // the player's cartoon outline: one extra draw per part, invisible from the sky anyway
  hero.root.traverse((o) => {
    if (o.name.endsWith('_outline')) nearOnly.push(o);
  });

  // nuages
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55, flatShading: true, transparent: true, opacity: 0.9, fog: true });
  cloudMat.color.setRGB(1, 1, 1).lerp(GOLDEN.horizon, 0.3);
  cloudMat.emissive.copy(GOLDEN.horizon).lerp(new THREE.Color(1, 1, 1), 0.5);
  cloudMat.emissiveIntensity = 0.55 * (1 - 0.75 * GOLDEN.stars);
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < (mobile ? 8 : 14); i++) {
    const c = add(new THREE.Group());
    const n = 4 + Math.floor(Math.random() * 4);
    // one mesh per cloud (its puffs merged): 1 draw call instead of 4 to 7
    const puffs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < n; k++) {
      const g = new THREE.IcosahedronGeometry(1, 1);
      g.scale(4 + Math.random() * 3, 2.4 + Math.random() * 1.5, 3.5 + Math.random() * 2);
      g.translate((k - n / 2) * 4 + Math.random() * 2, Math.random() * 2, (Math.random() - 0.5) * 5);
      puffs.push(g);
    }
    const merged = mergeGeometries(puffs);
    for (const g of puffs) g.dispose();
    if (merged) c.add(new THREE.Mesh(merged, cloudMat));
    skyOnly(c);
    // never over the island: from the sky view a cloud there hid the places
    // ...and not right in front of the camera either (a cloud there filled a corner of the screen)
    let ca = Math.random() * Math.PI * 2;
    for (let tries = 0; tries < 20 && CAMERA_AZIMUTHS.some((az) => Math.abs(Math.atan2(Math.sin(ca - az), Math.cos(ca - az))) < 0.9); tries++) ca = Math.random() * Math.PI * 2;
    const cr = 150 + Math.random() * 170;
    c.position.set(Math.cos(ca) * cr, 60 + Math.random() * 35, Math.sin(ca) * cr);
    c.userData.a = ca;
    c.userData.r = cr;
    c.userData.sp = 1.5 + Math.random() * 2;
    clouds.push(c);
  }

  // splashes (dolphin, whale)
  const splashes: { m: THREE.Mesh; t: number }[] = [];
  const splash = (p: THREE.Vector3): void => {
    const m = add(new THREE.Mesh(new THREE.RingGeometry(0.4, 1.0, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, 0.08, p.z);
    skyOnly(m);
    splashes.push({ m, t: 0 });
  };
  const rndSeaPoint = (rmin: number, rmax: number): THREE.Vector3 => {
    const a = Math.random() * Math.PI * 2;
    const r = rmin + Math.random() * (rmax - rmin);
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  };

  // --- camera ------------------------------------------------------------------------
  const OVERVIEW = { pos: new THREE.Vector3(-30, 120, 165), target: new THREE.Vector3(0, 2, 0) };
  // On a tall phone screen the wide island looked small with empty sea above and below: the
  // camera swings to the island's side and looks down more, so its long side runs up the screen
  // (bigger island, pins spread out instead of stacking). Wide screens keep the classic view.
  const OVERVIEW_PORTRAIT = new THREE.Vector3(-180, 260, 40);
  const overviewPos = (): THREE.Vector3 => {
    const t = THREE.MathUtils.clamp((portrait() - 1) / 0.6, 0, 1);
    const offset = OVERVIEW.pos.clone().sub(OVERVIEW.target).lerp(OVERVIEW_PORTRAIT, t);
    if (t < 1) offset.multiplyScalar(THREE.MathUtils.lerp(portrait(), 1, t));
    return OVERVIEW.target.clone().add(offset);
  };
  camera.position.copy(overviewPos());
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(OVERVIEW.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 10;
  controls.maxDistance = 340;
  controls.maxPolarAngle = 1.36;
  controls.screenSpacePanning = false;
  controls.update();

  /**
   * Camera spot for a place's close view. On a tall phone screen the camera backs away
   * (portrait()), and for some places that puts a hill between it and the place (the Funfair
   * sat behind the mountain): it then rises, step by step, until the ground around the place
   * is in clear view.
   */
  function closeView(loc: MapLocation): THREE.Vector3 {
    const p = loc.camTarget.clone().add(loc.camPos.clone().sub(loc.camTarget).multiplyScalar(Math.min(portrait(), 1.5)));
    const toward = new THREE.Vector3().subVectors(p, loc.camTarget).setY(0).normalize();
    const side = new THREE.Vector3(-toward.z, 0, toward.x);
    const probe = new THREE.Vector3();
    for (let lift = 0; lift < 8; lift++) {
      let blocked = 0;
      for (const [a, b] of VIEW_PROBES) {
        probe.copy(loc.camTarget).addScaledVector(side, a).addScaledVector(toward, b);
        probe.y = terrain.height(probe.x, probe.z) + 1;
        if (terrain.blocks(p, probe)) blocked++;
      }
      if (blocked === 0) break;
      p.y += 4;
    }
    return p;
  }
  function goTo(loc: MapLocation, then?: () => void): void {
    flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: closeView(loc), t1: loc.camTarget.clone(), t: 0, dur: 1.8, ...(then ? { then } : {}) };
    startTrip(loc);
  }

  // Back from a place: the camera opens on that place (not the whole island), the player stands
  // at its door and changes into its outfit in a puff of smoke, then waves.
  const back = opts.from ? locations.find((l) => l.key === opts.from && !l.locked) : undefined;
  if (back) {
    camera.position.copy(closeView(back));
    controls.target.copy(back.camTarget);
    controls.update();
    select(back);
    hero.face(camera.position.x - hero.root.position.x, camera.position.z - hero.root.position.z);
    const to = back.key;
    if (hero.outfit !== to) {
      window.setTimeout(() => {
        if (disposed) return;
        hero.setOutfit(to, true);
        window.setTimeout(() => {
          if (!disposed) void hero.playOnce('wave');
        }, 420);
      }, 600);
    }
  }

  // --- day / night ---------------------------------------------------------------------
  const cur: Preset = {
    ...DAY,
    sunDir: DAY.sunDir.clone(), sun: DAY.sun.clone(), hemiSky: DAY.hemiSky.clone(), hemiGround: DAY.hemiGround.clone(),
    zenith: DAY.zenith.clone(), horizon: DAY.horizon.clone(), deep: DAY.deep.clone(), shallow: DAY.shallow.clone(),
  };
  const mix = (a: Preset, b: Preset, k: number): void => {
    const n = (x: number, y: number): number => x + (y - x) * k;
    cur.sunDir.lerpVectors(a.sunDir, b.sunDir, k).normalize();
    for (const c of ['sun', 'hemiSky', 'hemiGround', 'zenith', 'horizon', 'deep', 'shallow'] as const) cur[c].lerpColors(a[c], b[c], k);
    for (const f of ['sunI', 'hemiI', 'fog', 'emissive', 'beam', 'glow', 'stars'] as const) cur[f] = n(a[f], b[f]);
  };
  const fogExp = scene.fog as THREE.FogExp2;
  function applyPreset(p: Preset): void {
    sun.color.copy(p.sun);
    sun.intensity = p.sunI;
    sun.position.copy(p.sunDir).multiplyScalar(180);
    hemi.color.copy(p.hemiSky);
    hemi.groundColor.copy(p.hemiGround);
    hemi.intensity = p.hemiI;
    const su = skyMat.uniforms;
    su.uZenith!.value.copy(p.zenith);
    su.uHorizon!.value.copy(p.horizon);
    su.uSunDir!.value.copy(p.sunDir);
    su.uSunColor!.value.copy(p.sun);
    su.uStars!.value = p.stars;
    su.uGlow!.value = p.glow;
    fogExp.color.copy(p.horizon);
    fogExp.density = p.fog;
    WU.uSunDir.value.copy(p.sunDir);
    WU.uSunColor.value.copy(p.sun).multiplyScalar(p.sunI / 2.6);
    WU.uDeep.value.copy(p.deep);
    WU.uShallow.value.copy(p.shallow);
    WU.uFogColor.value.copy(p.horizon);
    WU.uFogDensity.value = p.fog;
    WU.uNight.value = p.stars;
    for (const m of glowMats) m.emissiveIntensity = (m.userData.baseEmissive as number) * p.emissive;
    beamMat.opacity = p.beam;
    const bg = beam.userData.glow as THREE.Sprite | undefined;
    if (bg) bg.material.opacity = 0.3 + p.beam * 1.6;
    cloudMat.color.setRGB(1, 1, 1).lerp(p.horizon, 0.3);
    cloudMat.emissive.copy(p.horizon).lerp(new THREE.Color(1, 1, 1), 0.5);
    cloudMat.emissiveIntensity = 0.55 * (1 - 0.75 * p.stars);
    for (const w of warmLights) {
      w.light.intensity = (mobile ? 35 : 50) * p.stars;
      w.halo.material.opacity = 0.35 * p.stars;
    }
  }
  // Day/Night: the player's local clock decides each time the map opens; their manual
  // choice (button) wins for the whole visit (see timeOfDay.ts), then the clock takes over again.
  let night = visitMode.startsAtNight(new Date());
  if (night) mix(DAY, NIGHT, 1);
  applyPreset(cur);
  let tod: { from: Preset; to: Preset; t: number } | null = null;
  const todBtn = document.createElement('button');
  todBtn.className = 'tod-toggle';
  const renderTod = (): void => {
    todBtn.innerHTML = `<span class="tod-toggle__icon">${night ? ICONS.moon : ICONS.sun}</span><span>${night ? 'Night' : 'Day'}</span>`;
    todBtn.setAttribute('aria-label', night ? 'Switch to day' : 'Switch to night');
    todBtn.setAttribute('aria-pressed', String(night));
  };
  renderTod();
  todBtn.addEventListener('click', () => {
    night = !night;
    renderTod();
    visitMode.choose(night);
    const snap: Preset = {
      ...cur,
      sunDir: cur.sunDir.clone(), sun: cur.sun.clone(), hemiSky: cur.hemiSky.clone(), hemiGround: cur.hemiGround.clone(),
      zenith: cur.zenith.clone(), horizon: cur.horizon.clone(), deep: cur.deep.clone(), shallow: cur.shallow.clone(),
    };
    tod = { from: snap, to: night ? NIGHT : DAY, t: 0 };
  });
  document.body.appendChild(todBtn);

  // --- boucle -------------------------------------------------------------------------
  const tmp = new THREE.Vector3();
  let pinRect: DOMRect | null = null;
  let time = 0;
  let frameNo = 0;
  let dolphinState: { t: number; next: number; p?: THREE.Vector3; dir?: THREE.Vector3 } = { t: -1, next: 3 };
  let whaleState: { t: number; next: number; p?: THREE.Vector3 } = { t: -1, next: 8 };

  const stopTick = game.onTick((rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    time += dt;
    const t = time;

    if (tod) {
      tod.t = Math.min(1, tod.t + dt / 1.6);
      mix(tod.from, tod.to, easeInOut(tod.t));
      applyPreset(cur);
      renderer.shadowMap.needsUpdate = true; // the sun moves
      if (tod.t >= 1) tod = null;
    }
    WU.uTime.value = t;
    riverMat.uniforms.uTime!.value = t;
    for (const b of bobbers) {
      b.o.position.y = b.y + Math.sin(t * 1.1 + b.ph) * b.amp;
      b.o.quaternion.copy(b.q).multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * 0.8 + b.ph) * b.roll * 0.6, 0, Math.sin(t * 1.25 + b.ph) * b.roll)),
      );
    }
    wheel?.rotateZ(-dt * 0.22);
    carousel?.rotateY(dt * 0.6);
    beam.rotation.y = t * 0.7;

    for (const s of smoke) {
      const u = (s.userData.t + t * 0.09) % 1;
      s.position.copy(s.userData.base).add(tmp.set(Math.sin(u * 6 + s.userData.t * 9) * 0.5 + u * 2.5, u * 9, u * 1.2));
      s.scale.setScalar(0.8 + u * 3.5);
      s.material.opacity = Math.sin(Math.PI * u) * 0.55;
    }
    for (const g of birds) {
      const d = g.userData;
      const a = t * d.sp + d.ph;
      g.position.set(d.cx + Math.cos(a) * d.r, d.h + Math.sin(t * 0.7 + d.ph) * 1.5, d.cz + Math.sin(a) * d.r);
      g.rotation.y = -a;
      for (const w of g.children) if (w.userData.s) w.rotation.z = w.userData.s * Math.sin(t * d.flap + d.ph) * 0.55;
    }
    for (const c of clouds) {
      // they drift slowly AROUND the island, never across it
      c.userData.a += (c.userData.sp * 0.15 * dt) / c.userData.r;
      c.position.x = Math.cos(c.userData.a) * c.userData.r;
      c.position.z = Math.sin(c.userData.a) * c.userData.r;
    }
    for (const L of locations) {
      if (!L.locked) continue;
      for (const s of L.fog.children) s.position.y += Math.sin(t * 0.4 + s.userData.phase) * 0.01;
    }

    if (dolphin) {
      if (dolphinState.t < 0 && t > dolphinState.next) {
        const p = rndSeaPoint(72, 110);
        dolphinState = { t: 0, next: 0, p, dir: new THREE.Vector3(-p.z, 0, p.x).normalize() };
        dolphin.visible = true;
        splash(p);
      }
      if (dolphinState.t >= 0 && dolphinState.p && dolphinState.dir) {
        dolphinState.t += dt / 1.5;
        const u = dolphinState.t;
        const pos = dolphinState.p.clone().addScaledVector(dolphinState.dir, u * 11);
        pos.y = -1.2 + Math.sin(Math.PI * u) * 4.2;
        const vel = dolphinState.dir.clone().multiplyScalar(11);
        vel.y = Math.cos(Math.PI * u) * 4.2 * Math.PI;
        dolphin.position.copy(pos);
        dolphin.lookAt(pos.clone().sub(vel));
        if (u >= 1) {
          splash(pos);
          dolphin.visible = false;
          dolphinState = { t: -1, next: t + 5 + Math.random() * 6 };
        }
      }
    }
    if (whale) {
      if (whaleState.t < 0 && t > whaleState.next) {
        whaleState = { t: 0, next: 0, p: rndSeaPoint(95, 150) };
        whale.visible = true;
        whale.rotation.y = Math.random() * 6.28;
        splash(whaleState.p!);
      }
      if (whaleState.t >= 0 && whaleState.p) {
        whaleState.t += dt / 5;
        const u = whaleState.t;
        whale.position.set(whaleState.p.x, -4.2 + Math.sin(Math.PI * u) * 4.6, whaleState.p.z);
        whale.rotation.x = (u - 0.5) * 0.7;
        if (u >= 1) {
          whale.visible = false;
          splash(whaleState.p);
          whaleState = { t: -1, next: t + 12 + Math.random() * 10 };
        }
      }
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i]!;
      s.t += dt;
      s.m.scale.setScalar(1 + s.t * 4);
      (s.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - s.t * 0.7);
      if (s.t > 1.3) {
        scene.remove(s.m);
        s.m.geometry.dispose();
        splashes.splice(i, 1);
      }
    }

    // the player walks (or runs) to the picked location; the route lights up ahead of them
    if (trip) {
      const remaining = trip.total - trip.done;
      // a run ends on a few walking steps, so the arrival doesn't look like a skid
      const slow = trip.mode === 'run' && remaining < 3;
      const speed = slow ? Math.max(WALK_SPEED, trip.speed * (remaining / 3)) : trip.speed;
      if (slow) hero.play('walk', 0.3);
      trip.done = Math.min(trip.total, trip.done + speed * dt);
      // long trip: a puff of smoke, and the player pops out a little before the place
      if (trip.shortcut && !trip.puffed && trip.done > 3) {
        trip.puffed = true;
        puffs.push(makePuff(scene, hero.root.position, PLAYER_HEIGHT, NO_REFLECTION));
        trip.done = Math.max(trip.done, trip.total - SHORTCUT_LAST);
        tripAt(trip, trip.done, hero.root.position, tmp);
        puffs.push(makePuff(scene, hero.root.position, PLAYER_HEIGHT, NO_REFLECTION));
      }
      tripAt(trip, trip.done, hero.root.position, tmp);
      hero.face(tmp.x, tmp.z, dt);
      hero.setPace(speed);
      const onPath = THREE.MathUtils.clamp(trip.done - trip.pathStart, 0, trip.route.distance);
      walkerS = wrap(trip.route.from + trip.route.dir * onPath, loop.length);
      lastTripDone = onPath;
      if (trip.done >= trip.total) {
        walkerS = trip.target;
        trip = null;
        arrived = true;
        hero.face(camera.position.x - hero.root.position.x, camera.position.z - hero.root.position.z);
        void hero.playOnce('wave');
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) if (!puffs[i]!(dt)) puffs.splice(i, 1);
    routes.update(dt, lastTripDone, cur.stars, arrived);
    heroLight.position.copy(hero.root.position).add(tmp.set(0, 3, 0));
    heroLight.intensity = 16 * cur.stars;

    // each place's warm windows breathe like candlelight at night (two slow waves, out of phase)
    warmLights.forEach((w, i) => {
      const flicker = 0.86 + 0.08 * Math.sin(t * 2.3 + i * 1.7) + 0.06 * Math.sin(t * 7.1 + i * 3.1);
      w.light.intensity = (mobile ? 35 : 50) * cur.stars * flicker;
    });
    // the castle ghost: a slow loop around the towers, bobbing, fading in and out
    if (castle && ghost.visible) {
      const a = t * 0.35;
      ghost.position.set(castle.camTarget.x + Math.cos(a) * 9, castle.camTarget.y + 4 + Math.sin(t * 1.3) * 0.8, castle.camTarget.z + Math.sin(a) * 9);
      ghost.rotation.y = -a; // faces where it floats
      const fadeK = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.6));
      for (const c of ghost.children) if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshBasicMaterial) c.material.opacity = fadeK * (0.55 + 0.45 * cur.stars);
    }

    // camera flight to a location
    if (flight) {
      flight.t += dt / flight.dur;
      const u = easeInOut(Math.min(flight.t, 1));
      camera.position.lerpVectors(flight.p0, flight.p1, u);
      camera.position.y += Math.sin(Math.PI * u) * 18;
      controls.target.lerpVectors(flight.t0, flight.t1, u);
      if (flight.t >= 1) {
        const then = flight.then;
        flight = null;
        then?.();
      }
    }
    controls.enabled = !flight;
    controls.update();
    if (camera.position.y < 3) camera.position.y = 3;
    controls.target.y = Math.max(controls.target.y, 0);
    const tl = Math.hypot(controls.target.x, controls.target.z);
    if (tl > 220) {
      controls.target.x *= 220 / tl;
      controls.target.z *= 220 / tl;
    }
    sky.position.copy(camera.position);
    camera.updateMatrixWorld();

    // pins: projected to the screen, half-transparent if the island hides them
    // the canvas rect is read every 30 frames only (reading it right after writing pin styles
    // forced a layout every frame)
    frameNo++;
    if (frameNo % 30 === 1 || !pinRect) pinRect = renderer.domElement.getBoundingClientRect();
    const rect = pinRect;
    // seen from far, pins drop their sub-label ("Free play"): half as tall, they stop stacking up
    if (frameNo % 15 === 0) {
      const far = camera.position.distanceTo(controls.target) > 140;
      overlay.classList.toggle('map-pins--far', far);
      for (const o of nearOnly) o.visible = !far;
    }
    if (heroTag) {
      heroHead.copy(hero.root.position);
      heroHead.y += PLAYER_HEIGHT * 1.12;
      heroHead.project(camera);
      const hidden = heroHead.z > 1;
      setPinStyle(heroTag, 'display', hidden ? 'none' : 'block');
      if (!hidden) {
        const hx = rect.left + (heroHead.x * 0.5 + 0.5) * rect.width;
        const hy = rect.top + (-heroHead.y * 0.5 + 0.5) * rect.height;
        setPinStyle(heroTag, 'transform', `translate(${Math.round(hx)}px, ${Math.round(hy)}px) translate(-50%, -100%)`);
      }
    }
    if (frameNo % 30 === 1) for (const L of locations) L.size ={ w: L.el.offsetWidth, h: L.el.querySelector('.map-pin__badge')?.clientHeight ?? 36 };
    const placed: { x: number; top: number; w: number; h: number }[] = [];
    const screen: { L: MapLocation; x: number; y: number }[] = [];
    for (const L of locations) {
      if (frameNo % 12 === 0) setPinStyle(L.el, 'opacity', terrain.blocks(camera.position, L.pin) ? '0.35' : '1');
      tmp.copy(L.pin);
      tmp.y += Math.sin(t * 2 + L.id) * 0.35;
      tmp.project(camera);
      const behind = tmp.z > 1;
      setPinStyle(L.el, 'display', behind ? 'none' : 'flex');
      if (!behind) {
        screen.push({ L, x: rect.left + (tmp.x * 0.5 + 0.5) * rect.width, y: rect.top + (-tmp.y * 0.5 + 0.5) * rect.height });
      }
    }
    // No overlap: from the bottom of the screen up, a pin that touches one
    // already placed rises, its stem lengthens (smoothed so it does not jitter).
    screen.sort((a, b) => b.y - a.y);
    for (const s of screen) {
      const { w, h } = s.L.size ?? { w: 120, h: 36 };
      const base = s.y - 25; // bottom of the pin with the normal stem (16 px + 9 px dot)
      let top = base - h;
      for (let moved = true, n = 0; moved && n < 8; n++) {
        moved = false;
        for (const p of placed) {
          if (Math.abs(p.x - s.x) < (p.w + w) / 2 + 4 && top < p.top + p.h + 4 && top + h > p.top - 4) {
            top = p.top - h - 6;
            moved = true;
          }
        }
      }
      placed.push({ x: s.x, top, w, h });
      const want = base - h - top;
      s.L.lift = (s.L.lift ?? 0) + (want - (s.L.lift ?? 0)) * Math.min(1, dt * 12);
      const stem = (s.L.stem ??= s.L.el.querySelector<HTMLElement>('.map-pin__stem') ?? undefined);
      if (stem) setPinStyle(stem, 'height', `${Math.round(16 + s.L.lift)}px`);
      setPinStyle(s.L.el, 'transform', `translate(${Math.round(s.x * 2) / 2}px, ${Math.round(s.y * 2) / 2}px) translate(-50%, -100%)`);
      // the nearest pin (lowest on screen) goes in front: no stem crosses a name
      setPinStyle(s.L.el, 'zIndex', s.L === selected ? '10000' : String(Math.round(s.y)));
    }
  });

  function dispose(): void {
    disposed = true;
    stopTick();
    hero.dispose();
    routes.dispose();
    controls.dispose();
    overlay.remove();
    todBtn.remove();
    for (const o of added) scene.remove(o);
    for (const s of splashes) scene.remove(s.m);
    water.dispose();
    for (const L of locations) for (const m of L.meshes) m.material = m.userData.origMat as THREE.Material;
    for (const o of hidden) o.visible = true;
    renderer.toneMapping = saved.toneMapping;
    renderer.toneMappingExposure = saved.exposure;
    renderer.shadowMap.enabled = saved.shadows;
    renderer.shadowMap.type = saved.shadowType;
    renderer.shadowMap.autoUpdate = saved.shadowAuto;
    camera.layers.disable(NO_REFLECTION);
    if (renderer.getPixelRatio() !== saved.pixelRatio && mobile) renderer.setPixelRatio(saved.pixelRatio);
    scene.fog = saved.fog;
    scene.background = saved.background;
    scene.environment = saved.environment;
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.far = saved.far;
    camera.updateProjectionMatrix();
  }

  return { island, dispose };
}
