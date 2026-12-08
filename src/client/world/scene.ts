// P2 (Nassime): camera, lights, rendering, .glb loading.
// Reused by map.ts and location.ts, which adjust the camera and decor
// for each location. Contract: 00-projet-et-contrat.md §6.3.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'meshoptimizer';

const MAX_PIXEL_RATIO = 2;

export type FrameListener = (deltaSeconds: number) => void;

export interface GameScene {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  loadGLB(url: string): Promise<THREE.Group>;
  /** Subscribes to per-frame updates (e.g. AnimationMixer.update). Returns an unsubscribe function. */
  onTick(listener: FrameListener): () => void;
  start(onFrame?: FrameListener): void;
  /**
   * Capture mode (dev tools: trailer clips, deterministic screenshots). While manual, the
   * real-time loop stops advancing the game; step(dt) advances it by exactly dt and renders.
   */
  setManual(manual: boolean): void;
  step(deltaSeconds: number): void;
  dispose(): void;
}

export function createScene(canvas: HTMLCanvasElement): GameScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14101c); // warm café night, by default

  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 100);
  camera.position.set(0, 0.22, 0.42);
  camera.lookAt(0, 0.1, 0);

  addWarmEveningLighting(scene);

  // Fake, cheap reflection for transparent glass (pitfall §"transparent glass":
  // never `transmission`, too heavy on mobile — a precomputed environment is enough).
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // An already-downloaded .glb (returning customer, preloaded glass) does not hit the network again.
  THREE.Cache.enabled = true;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  function resize(): void {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  function loadGLB(url: string): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          // GLTFLoader returns animations separately (gltf.animations), not on
          // gltf.scene: they are copied over so AnimationMixer finds them via
          // scene.animations (cf. customers.ts).
          gltf.scene.animations = gltf.animations;
          resolve(gltf.scene);
        },
        undefined,
        reject,
      );
    });
  }

  let frameHandle = 0;
  let lastTime = performance.now();
  const listeners = new Set<FrameListener>();

  function onTick(listener: FrameListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  // Adaptive quality: if a phone cannot hold ~50 FPS, the render resolution is lowered
  // in steps (2 → 1.5 → 1.25 → 1). Never the reverse mid-game,
  // to avoid the image "pumping".
  const DPR_STEPS = [2, 1.5, 1.25, 1];
  let dprStep = DPR_STEPS.findIndex((d) => d <= Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  if (dprStep < 0) dprStep = DPR_STEPS.length - 1;
  let slowTime = 0;
  let sampleTime = 0;
  let sampleFrames = 0;
  function adaptQuality(dt: number): void {
    if (dt > 0.5 || document.hidden) return; // onglet en pause : on ne mesure pas
    sampleTime += dt;
    sampleFrames++;
    if (sampleTime < 1) return;
    const fps = sampleFrames / sampleTime;
    sampleTime = 0;
    sampleFrames = 0;
    slowTime = fps < 48 ? slowTime + 1 : 0;
    if (slowTime >= 2 && dprStep < DPR_STEPS.length - 1) {
      dprStep++;
      slowTime = 0;
      renderer.setPixelRatio(DPR_STEPS[dprStep]!);
      resize();
    }
  }

  let manual = false;
  let frameListener: FrameListener | undefined;

  function advance(deltaSeconds: number): void {
    frameListener?.(deltaSeconds);
    for (const listener of listeners) listener(deltaSeconds);
    renderer.render(scene, camera);
  }

  function start(onFrame?: FrameListener): void {
    frameListener = onFrame;
    function tick(now: number): void {
      const deltaSeconds = (now - lastTime) / 1000;
      lastTime = now;
      if (!manual) {
        adaptQuality(deltaSeconds);
        advance(deltaSeconds);
      }
      frameHandle = requestAnimationFrame(tick);
    }
    frameHandle = requestAnimationFrame(tick);
  }

  function setManual(on: boolean): void {
    manual = on;
    lastTime = performance.now();
  }

  function step(deltaSeconds: number): void {
    advance(deltaSeconds);
  }

  function dispose(): void {
    cancelAnimationFrame(frameHandle);
    resizeObserver.disconnect();
    renderer.dispose();
  }

  return { scene, camera, renderer, loadGLB, onTick, start, setManual, step, dispose };
}

function addWarmEveningLighting(scene: THREE.Scene): void {
  // Cool night sky above, warm wood/counter bounce below.
  scene.add(new THREE.HemisphereLight(0x6b5a7a, 0x2a1d14, 0.4));

  // The café lamp: warm, close, soft (each location adds its own lights).
  const lamp = new THREE.PointLight(0xffb066, 1.5, 10, 2);
  lamp.position.set(0.3, 0.6, 0.4);
  scene.add(lamp);

  // A light backlight to lift the glass off the background.
  const rim = new THREE.DirectionalLight(0xffd9a0, 0.4);
  rim.position.set(-0.5, 0.8, -0.3);
  scene.add(rim);
}
