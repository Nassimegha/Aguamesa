// P2 (Nassime) : arrivée des clients, réactions branchées sur les événements de P1.
// P1 n'a pas encore livré onPourStart/onPourEnd(result)/onNightEnd(summary)
// (brief 02 §"Tu dépends de", prévu dim 23 nov). En attendant, ce module expose
// reactTo() directement ; P1 pourra l'appeler depuis onPourEnd une fois prêt.
import * as THREE from 'three';
import type { GameScene } from './scene';

/** Any id of world/customers.manifest.json (180 customers, char_<id>.glb, 00 §6.3). */
export type CustomerId = string;

const customerUrl = (id: CustomerId): string => `/assets/models/char_${id}.glb`;

const ANIMATION_NAMES = ['idle', 'happy', 'meh', 'splashed'] as const;
type AnimationName = (typeof ANIMATION_NAMES)[number];

/** Forme minimale de PourResult (00 §6.1) dont une réaction a besoin. */
export interface PourOutcome {
  score: number;
  overflow: boolean;
}

export interface Customer {
  readonly id: CustomerId;
  readonly root: THREE.Object3D;
  /** Rejoue idle en boucle (appel au départ, ou pour revenir à l'attente). */
  idle(): void;
  /** Choisit happy / meh / splashed selon le résultat (brief 02 Tâche 3). */
  reactTo(outcome: PourOutcome): void;
  dispose(): void;
}

export function outcomeToAnimation(outcome: PourOutcome): AnimationName {
  if (outcome.overflow) return 'splashed';
  if (outcome.score >= 95) return 'happy';
  return 'meh';
}

// ---------------------------------------------------------------------------
// Illustrated look for the customers (stylized NPR, cheap on mobile):
//  - a warm RIM LIGHT on the silhouette, so a customer always separates from a dark bar;
//  - an OUTLINE (inverted hull: the same mesh, pushed out along its normals, back faces only,
//    dark brown), the classic cartoon contour, one extra draw per part.
// ---------------------------------------------------------------------------
const RIM_COLOR = new THREE.Color(0xffd9a8);
const RIM_STRENGTH = 0.55;
const OUTLINE_COLOR = 0x2a1810;
/**
 * Outline thickness in WORLD metres. Each mesh gets its own local value: meshopt quantizes
 * positions and compensates with a node scale (≈ 0.15-0.2 here), so a fixed local width
 * came out ~2 mm thin and invisible.
 */
const OUTLINE_WORLD_WIDTH = 0.0045;

function addRim(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: RIM_COLOR };
    shader.uniforms.rimStrength = { value: RIM_STRENGTH };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float rimDot = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
        reflectedLight.directDiffuse += rimColor * pow(rimDot, 3.0) * rimStrength * diffuseColor.rgb;`,
      );
  };
  material.customProgramCacheKey = () => 'aguamesa-rim';
  material.needsUpdate = true;
}

/** One outline material per mesh (its width uniform depends on that mesh's scale). */
function outlineMaterialFor(localWidth: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: OUTLINE_COLOR, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.outlineWidth = { value: localWidth };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float outlineWidth;')
      .replace(
        '#include <begin_vertex>',
        // `normal` is the raw attribute (MeshBasicMaterial has no objectNormal: it's unlit)
        '#include <begin_vertex>\ntransformed += normalize(normal) * outlineWidth;',
      );
  };
  m.customProgramCacheKey = () => 'aguamesa-outline';
  return m;
}

/**
 * Rim light on every opaque part, outline on the parts big enough to read.
 * `worldWidth`: outline thickness in world units (the map's player is seen from much farther
 * than a customer at the counter, so it passes a thicker line).
 */
export function stylize(root: THREE.Object3D, worldWidth = OUTLINE_WORLD_WIDTH): void {
  const meshes: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  const worldScale = new THREE.Vector3();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const opaque = mats.every((m) => !m.transparent);
    const glowing = mats.some((m) => m instanceof THREE.MeshStandardMaterial && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0);
    for (const m of mats) if (m instanceof THREE.MeshStandardMaterial && opaque && !glowing) addRim(m);
    // the eyes and mouth sit on the face: their own outline would be lost inside the head
    if (!opaque || glowing || /^(Eyes|Mouth)/.test(mesh.name)) continue;
    mesh.getWorldScale(worldScale);
    const s = Math.max(1e-4, (worldScale.x + worldScale.y + worldScale.z) / 3);
    const outline = new THREE.Mesh(mesh.geometry, outlineMaterialFor(worldWidth / s));
    outline.name = `${mesh.name}_outline`;
    outline.renderOrder = -1;
    mesh.add(outline);
  }
}

export async function spawnCustomer(
  game: GameScene,
  id: CustomerId,
  position: THREE.Vector3 = new THREE.Vector3(),
): Promise<Customer> {
  const root = await game.loadGLB(customerUrl(id));
  stylize(root);
  // Les animations écrivent la position du nœud animé (le personnage revient à l'origine
  // à chaque image) : on place donc un support autour, et c'est le support qu'on déplace.
  const holder = new THREE.Group();
  holder.name = `customer_${id}`;
  holder.position.copy(position);
  holder.add(root);
  game.scene.add(holder);

  const mixer = new THREE.AnimationMixer(root);
  const clips = new Map<AnimationName, THREE.AnimationClip>();
  for (const name of ANIMATION_NAMES) {
    const clip = THREE.AnimationClip.findByName(root.animations, name);
    if (clip) clips.set(name, clip);
    else console.warn(`char_${id}.glb : animation "${name}" introuvable`);
  }

  let current: THREE.AnimationAction | null = null;

  function play(name: AnimationName, loop: boolean): void {
    const clip = clips.get(name);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    if (current && current !== action) current.crossFadeTo(action, 0.15, false);
    action.play();
    current = action;
  }

  const unsubscribe = game.onTick((deltaSeconds) => mixer.update(deltaSeconds));

  function idle(): void {
    play('idle', true);
  }

  function reactTo(outcome: PourOutcome): void {
    play(outcomeToAnimation(outcome), false);
  }

  function dispose(): void {
    unsubscribe();
    mixer.stopAllAction();
    game.scene.remove(holder);
  }

  idle();

  return { id, root, idle, reactTo, dispose };
}
