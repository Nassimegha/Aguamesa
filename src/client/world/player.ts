// P2 (Nassime) : le personnage joueur (homme ou femme) qui marche sur la carte de l'île.
// Fabriqué par blender/build_player.py (même style que les clients) : pièces rigides animées,
// tenues modulaires dans le même .glb (« O_<tenue>__<partie> », une seule visible à la fois),
// clips idle / walk / run / wave / enter, fondus enchaînés de 0,25 s.
//
// La marche ne glisse pas : PLAYER_GAIT reprend la foulée du script Blender, et la vitesse du
// clip suit la vitesse réelle du personnage (setPace).
import * as THREE from 'three';
import type { GameScene } from './scene';
import type { LocationId } from './location';
import { stylize } from './customers';

export type PlayerLook = 'man' | 'woman';
export type Outfit = 'base' | LocationId;
export type PlayerClip = 'idle' | 'walk' | 'run' | 'wave' | 'enter';

/**
 * Distance covered by one loop of the walk / run clips, in player heights, and the loop
 * length in seconds. Mirrors WALK / RUN and stride() in blender/build_player.py.
 */
export const PLAYER_GAIT: Readonly<Record<'walk' | 'run', { stride: number; loop: number }>> = {
  walk: { stride: 0.538, loop: 24 / 24 },
  run: { stride: 0.947, loop: 16 / 24 },
};

/** The model's height in its own units (feet at 0, top of the head). */
const MODEL_HEIGHT = 1.03;

export type Player = {
  /** Put this in the scene; move and turn it. Its feet are at y = 0. */
  readonly root: THREE.Group;
  readonly look: PlayerLook;
  readonly outfit: Outfit;
  play(clip: PlayerClip, fade?: number): void;
  /** One-shot clip (wave, enter), then back to `then` (idle by default). Resolves when it ends. */
  playOnce(clip: 'wave' | 'enter', then?: PlayerClip): Promise<void>;
  /** World speed (units / s) while walking or running: sets the clip speed so feet don't slide. */
  setPace(speed: number): void;
  setOutfit(outfit: Outfit, puff?: boolean): void;
  /** Turns the player to face a direction on the ground (smoothly if `dt` is given). */
  face(dx: number, dz: number, dt?: number): void;
  dispose(): void;
};

// ---------------------------------------------------------------- saved choices (per device)
const LOOK_KEY = 'aguamesa.playerLook';
const OUTFIT_KEY = 'aguamesa.playerOutfit';

export function savedLook(): PlayerLook | null {
  try {
    const v = localStorage.getItem(LOOK_KEY);
    return v === 'man' || v === 'woman' ? v : null;
  } catch {
    return null; // storage blocked (private window, Devvit reset): we'll just ask again
  }
}
export function saveLook(look: PlayerLook): void {
  try {
    localStorage.setItem(LOOK_KEY, look);
  } catch {
    /* not remembered, no harm */
  }
}
const OUTFITS: readonly Outfit[] = ['base', 'cafe', 'beach', 'chalet', 'fair', 'pirate', 'castle'];
export function savedOutfit(): Outfit {
  try {
    const v = localStorage.getItem(OUTFIT_KEY);
    const found = OUTFITS.find((o) => o === v);
    return found ?? 'base';
  } catch {
    return 'base';
  }
}
export function saveOutfit(outfit: Outfit): void {
  try {
    localStorage.setItem(OUTFIT_KEY, outfit);
  } catch {
    /* not remembered, no harm */
  }
}

// ---------------------------------------------------------------- shared little textures
let softTex: THREE.CanvasTexture | null = null;
function soft(): THREE.CanvasTexture {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  softTex.colorSpace = THREE.SRGBColorSpace;
  return softTex;
}

/**
 * A 0.4 s puff of smoke and sparks at `pos` (outfit change, short-cut travel). Returns a
 * function to call every frame; it returns false when the puff is over (and cleans up).
 */
export function makePuff(scene: THREE.Scene, pos: THREE.Vector3, size: number, layer = 0): (dt: number) => boolean {
  const group = new THREE.Group();
  group.position.copy(pos);
  const parts: { s: THREE.Sprite; v: THREE.Vector3; spark: boolean }[] = [];
  for (let i = 0; i < 14; i++) {
    const spark = i >= 10;
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: soft(),
        color: spark ? 0xffd27a : 0xf6efe6,
        transparent: true,
        depthWrite: false,
        blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
    const v = new THREE.Vector3(Math.cos(a), spark ? 1.4 + Math.random() : 0.25 + Math.random() * 0.5, Math.sin(a)).multiplyScalar(size * (spark ? 1.6 : 1.1));
    s.position.set(0, size * 0.45, 0);
    s.scale.setScalar(size * (spark ? 0.18 : 0.55));
    s.layers.set(layer);
    group.add(s);
    parts.push({ s, v, spark });
  }
  scene.add(group);
  let t = 0;
  return (dt: number): boolean => {
    t += dt;
    const k = t / 0.45;
    for (const p of parts) {
      p.s.position.addScaledVector(p.v, dt * (1.4 - k));
      p.s.scale.multiplyScalar(1 + dt * (p.spark ? 0.5 : 2.2));
      p.s.material.opacity = Math.max(0, 1 - k) * (p.spark ? 1 : 0.9);
    }
    if (k < 1) return true;
    scene.remove(group);
    for (const p of parts) p.s.material.dispose();
    return false;
  };
}

/**
 * Loads the player, `height` world units tall. `outlineWidth` is the contour thickness in
 * world units (thicker on the map, seen from the sky). The returned player is not in the
 * scene yet: add `player.root` where you want it.
 */
export async function loadPlayer(
  game: GameScene,
  look: PlayerLook,
  height: number,
  opts: { outfit?: Outfit; outlineWidth?: number; layer?: number } = {},
): Promise<Player> {
  const model = await game.loadGLB(`/assets/models/player_${look}.glb`);
  const root = new THREE.Group();
  root.name = `player_${look}`;
  model.scale.setScalar(height / MODEL_HEIGHT);
  root.add(model);

  // soft disc shadow (no real-time shadow: cheap, and always readable from the sky)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(height * 0.24, 20),
    new THREE.MeshBasicMaterial({ map: soft(), color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = height * 0.012;
  shadow.renderOrder = 2;
  root.add(shadow);

  const outfitNodes = new Map<Outfit, THREE.Object3D[]>();
  model.traverse((o) => {
    const m = /^O_([a-z]+)__/.exec(o.name);
    const key = m ? OUTFITS.find((k) => k === m[1]) : undefined;
    if (key) {
      const list = outfitNodes.get(key) ?? [];
      list.push(o);
      outfitNodes.set(key, list);
    }
  });
  // the outline width depends on the world scale: stylize after scaling
  root.updateMatrixWorld(true);
  stylize(model, opts.outlineWidth ?? height * 0.02);
  if (opts.layer !== undefined) {
    const layer = opts.layer;
    root.traverse((o) => o.layers.set(layer));
  }

  let outfit: Outfit = opts.outfit ?? 'base';
  const showOutfit = (o: Outfit): void => {
    for (const [k, nodes] of outfitNodes) for (const n of nodes) n.visible = k === o;
  };
  showOutfit(outfit);

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of model.animations) actions.set(clip.name, mixer.clipAction(clip));
  let current: THREE.AnimationAction | null = null;
  let currentName: PlayerClip | null = null;

  function play(clip: PlayerClip, fade = 0.25): void {
    const next = actions.get(clip);
    if (!next || currentName === clip) return;
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = false;
    next.timeScale = 1;
    next.enabled = true;
    next.play();
    if (current) current.crossFadeTo(next, fade, false);
    current = next;
    currentName = clip;
  }

  function playOnce(clip: 'wave' | 'enter', then: PlayerClip = 'idle'): Promise<void> {
    const next = actions.get(clip);
    if (!next) return Promise.resolve();
    next.reset();
    next.setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.timeScale = 1;
    next.play();
    if (current && current !== next) current.crossFadeTo(next, 0.2, false);
    current = next;
    currentName = clip;
    return new Promise((resolve) => {
      const onDone = (e: { action: THREE.AnimationAction }): void => {
        if (e.action !== next) return;
        mixer.removeEventListener('finished', onDone);
        if (currentName === clip) {
          currentName = null;
          if (then !== clip) play(then, 0.3);
        }
        resolve();
      };
      mixer.addEventListener('finished', onDone);
    });
  }

  function setPace(speed: number): void {
    if (!current || (currentName !== 'walk' && currentName !== 'run')) return;
    const g = PLAYER_GAIT[currentName];
    const natural = (g.stride * height) / g.loop; // world units / s at timeScale 1
    current.timeScale = THREE.MathUtils.clamp(speed / natural, 0.4, 2.2);
  }

  const puffs: ((dt: number) => boolean)[] = [];
  function setOutfit(next: Outfit, puff = false): void {
    if (next === outfit) return;
    outfit = next;
    saveOutfit(next);
    if (!puff || !root.parent) {
      showOutfit(next);
      return;
    }
    const scene = game.scene;
    const p = root.getWorldPosition(new THREE.Vector3());
    puffs.push(makePuff(scene, p, height, opts.layer ?? 0));
    // swap while the smoke is thickest
    window.setTimeout(() => showOutfit(next), 120);
  }

  let yaw = 0;
  function face(dx: number, dz: number, dt?: number): void {
    if (Math.abs(dx) + Math.abs(dz) < 1e-6) return;
    // the model looks toward -Z (Blender +Y)
    const want = Math.atan2(-dx, -dz);
    let d = want - yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    yaw += dt === undefined ? d : d * Math.min(1, dt * 10);
    root.rotation.y = yaw;
  }

  play('idle', 0);
  const stop = game.onTick((dt) => {
    mixer.update(Math.min(dt, 0.05));
    for (let i = puffs.length - 1; i >= 0; i--) if (!puffs[i]!(dt)) puffs.splice(i, 1);
  });

  return {
    root,
    look,
    get outfit() {
      return outfit;
    },
    play,
    playOnce,
    setPace,
    setOutfit,
    face,
    dispose() {
      stop();
      mixer.stopAllAction();
      root.removeFromParent();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}
