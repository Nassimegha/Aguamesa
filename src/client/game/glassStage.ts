// src/client/game/glassStage.ts — P1
// The 3D side of a round: the real `playGlass` used by round.ts / levelPlayer.ts.
// Puts glass N on the counter, lets the player pour once, keeps it visible until the
// next glass replaces it.
//
// The glasses have weight: a new glass slides in from the right of the screen, slows down
// into place with a small recoil and a lean (glassMotion.ts), and the finished one slides
// out to the left while it arrives. The liquid sloshes with it (liquid.ts). Input, timing
// and scores are unchanged: the session is created and ready exactly as before.

import * as THREE from 'three';
import type { GlassSpec } from '../../shared/types';
import type { PourSound } from './audio';
import { showCrowdLine, type CrowdLine, type CrowdLineData } from './crowdLine';
import { loadGlass, type Glass, type GlbLoader } from './glass';
import { SLIDE, createEntry, createSpring, exitOffset, stepEntry, stepLean, type Spring } from './glassMotion';
import type { LiquidColors } from './liquid';
import { createPourSession, type PourSession } from './pourSession';
import type { GlassHooks, PlayGlass } from './round';

/** What the stage needs from P2's GameScene (world/scene.ts). */
export interface StageScene {
  readonly scene: THREE.Scene;
  /** Optional: lets the spin twist fade the line when it turns away from the player. */
  readonly camera?: THREE.Camera;
  /** Optional: used to prepare the shaders before the first press (see warmUpGlass). */
  readonly renderer?: THREE.WebGLRenderer;
  loadGLB: GlbLoader;
  onTick(listener: (deltaSeconds: number) => void): () => void;
}

export interface GlassStageOptions {
  game: StageScene;
  /** The element the player presses on (the game canvas). */
  inputElement: HTMLElement;
  /** Where the glass goes, e.g. LoadedLocation.placeGlass from world/location.ts. */
  placeGlass?(root: THREE.Object3D): void;
  colors?: LiquidColors;
  baseUrl?: string;
  /** Sounds and vibration, shared by every glass (createGameAudio from audio.ts). */
  sound?: PourSound;
}

export interface GlassStage {
  playGlass: PlayGlass;
  /** The glass on the counter right now (null before the first one). */
  readonly current: { glass: Glass; session: PourSession; index: number } | null;
  /**
   * Shows the crowd line on glass `index` (call it from onServerResult). Ignored if that
   * glass is already gone (the server answered after the next glass appeared).
   */
  showCrowd(index: number, data: CrowdLineData): void;
  /** Removes the last glass (end of the night). */
  clear(): void;
}

/**
 * Compiles the shaders of everything in the glass NOW, including the parts that are still
 * hidden (the liquid at level 0, the stream, the ice cube, the drops...). Otherwise the GPU
 * compiles them the first time they appear, which is exactly during the first press: the
 * phone freezes for a moment and the pour feels wrong.
 */
export function warmUpGlass(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  root: THREE.Object3D,
): void {
  const hidden: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (!obj.visible) {
      hidden.push(obj);
      obj.visible = true;
    }
  });
  renderer.compile(scene, camera);
  for (const obj of hidden) obj.visible = false;
}

/** The slide of a glass along the counter: `axis` = towards the right of the screen. */
type Slide = { axis: THREE.Vector3; leanAxis: THREE.Vector3; distance: number };

type StageEntry = {
  glass: Glass;
  session: PourSession;
  index: number;
  crowd: CrowdLine | null;
  stopTick: () => void;
  /** Parent of glass.root, placed on the anchor: the slide moves it, twists keep the root. */
  carrier: THREE.Group;
  home: THREE.Vector3;
  slide: Slide | null;
  /** Offset along the slide axis while arriving (null once in place). */
  entry: Spring | null;
  lean: Spring;
  offset: number;
  speed: number;
  /** Seconds since it started leaving, −1 while it is the current glass. */
  leaving: number;
  leaveFrom: number;
};

const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function createGlassStage(options: GlassStageOptions): GlassStage {
  const { game } = options;
  let current: StageEntry | null = null;
  /** Finished glasses still sliding out: they keep ticking, then are disposed. */
  const leaving = new Set<StageEntry>();
  // Bumped by every clear(): a glass that finishes loading after the player left
  // (exit button) is thrown away instead of appearing on the next screen.
  let generation = 0;

  function disposeEntry(entry: StageEntry): void {
    entry.stopTick();
    entry.crowd?.dispose();
    entry.session.dispose();
    entry.glass.dispose();
    entry.carrier.removeFromParent();
    leaving.delete(entry);
  }

  function clear(): void {
    generation++;
    for (const entry of leaving) disposeEntry(entry);
    if (!current) return;
    disposeEntry(current);
    current = null;
  }

  /** The way in and out: along the camera's right, far enough to start off screen. */
  function slideFor(home: THREE.Vector3): Slide | null {
    const camera = game.camera;
    if (!camera || prefersReducedMotion()) return null;
    camera.updateMatrixWorld();
    const axis = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).setY(0);
    if (axis.lengthSq() < 1e-6) return null;
    axis.normalize();
    let halfWidth = 0.5;
    if (camera instanceof THREE.PerspectiveCamera) {
      const distance = camera.getWorldPosition(new THREE.Vector3()).distanceTo(home);
      halfWidth = distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    }
    return {
      axis,
      leanAxis: new THREE.Vector3(0, 1, 0).cross(axis).normalize(),
      distance: THREE.MathUtils.clamp(halfWidth + 0.08, 0.25, 1.1),
    };
  }

  /** Slides the carrier (in, or out) and leans it against its acceleration. */
  function moveCarrier(entry: StageEntry, dt: number): void {
    const slide = entry.slide;
    if (!slide || !(dt > 0)) return;
    let offset = 0;
    if (entry.leaving >= 0) {
      entry.leaving += dt;
      offset = entry.leaveFrom - exitOffset(entry.leaving, slide.distance);
    } else if (entry.entry) {
      if (stepEntry(entry.entry, dt)) entry.entry = null;
      offset = entry.entry?.x ?? 0;
    }
    const speed = (offset - entry.offset) / dt;
    const accel = (speed - entry.speed) / dt;
    entry.offset = offset;
    entry.speed = speed;
    stepLean(entry.lean, accel, dt);
    entry.carrier.position.copy(entry.home).addScaledVector(slide.axis, offset);
    // The top lags behind: it tips away from the acceleration, pivoting on the base.
    entry.carrier.quaternion.setFromAxisAngle(slide.leanAxis, -entry.lean.x);
  }

  /** The finished glass slides out to the left (or just goes, without a slide). */
  function sendAway(entry: StageEntry): void {
    if (!entry.slide || entry.session.state !== 'done') {
      disposeEntry(entry);
      return;
    }
    entry.leaving = 0;
    entry.leaveFrom = entry.offset;
    entry.entry = null;
    entry.speed = 0;
    leaving.add(entry);
  }

  async function playGlass(spec: GlassSpec, index: number, hooks: GlassHooks) {
    generation++;
    if (current) sendAway(current);
    current = null;
    const seen = generation;
    const glass = await loadGlass((url) => game.loadGLB(url), spec.model, options.baseUrl);
    if (seen !== generation) {
      // The stage was cleared while this glass loaded (the player left mid-game):
      // drop it and never resolve, so the round loop stays parked and submits nothing.
      glass.dispose();
      return new Promise<never>(() => {});
    }
    options.placeGlass?.(glass.root);
    // The carrier takes the anchor position; the root stays at its origin inside it.
    const carrier = new THREE.Group();
    carrier.name = 'GLASS_CARRIER';
    carrier.position.copy(glass.root.position);
    glass.root.position.set(0, 0, 0);
    carrier.add(glass.root);
    game.scene.add(carrier);
    const home = carrier.position.clone();
    const slide = slideFor(home);
    const arriving = slide ? createEntry(slide.distance) : null;
    if (slide && arriving) carrier.position.addScaledVector(slide.axis, arriving.x);

    const session = createPourSession({
      glass,
      spec,
      inputElement: options.inputElement,
      events: { onPourStart: hooks.onPourStart },
      ...(options.colors ? { colors: options.colors } : {}),
      ...(game.camera ? { camera: game.camera } : {}),
      ...(options.sound ? { sound: options.sound } : {}),
    });
    if (game.renderer && game.camera) warmUpGlass(game.renderer, game.scene, game.camera, glass.root);
    const entry: StageEntry = {
      glass,
      session,
      index,
      crowd: null,
      stopTick: () => {},
      carrier,
      home,
      slide,
      entry: arriving,
      lean: createSpring(),
      offset: arriving?.x ?? 0,
      speed: arriving?.v ?? 0,
      leaving: -1,
      leaveFrom: 0,
    };
    entry.stopTick = game.onTick((dt) => {
      moveCarrier(entry, dt);
      session.update(dt);
      entry.crowd?.update(dt);
      if (entry.leaving >= SLIDE.exitSeconds) disposeEntry(entry);
    });
    current = entry;
    return session.finished;
  }

  function showCrowd(index: number, data: CrowdLineData): void {
    if (!current || current.index !== index) return; // that glass is gone
    current.crowd?.dispose();
    current.crowd = showCrowdLine(current.glass, data, game.camera ? { camera: game.camera } : {});
  }

  return {
    playGlass,
    get current() {
      return current ? { glass: current.glass, session: current.session, index: current.index } : null;
    },
    showCrowd,
    clear,
  };
}
