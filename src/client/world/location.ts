// P2 (Nassime): counter decor for each location.
// Each loc_<location>.glb carries 3 markers (same convention as the empties
// LIQUID_* of the glasses, contract 00 §6.3):
//   GLASS_ANCHOR   - where to place the active glass
//   CAMERA_POS     - camera position for this location
//   CAMERA_TARGET  - point the camera looks at
// Optional markers (loc_cafe v2):
//   UI_DIALOGUE_ANCHOR - above the customer's head (HTML speech bubble)
//   UI_STREAK_ANCHOR   - on the slate board
//   CHALKBOARD         - mesh repainted here (today's specials + streak)
//   CANDLE_FLAME_n     - flickering flames
import * as THREE from 'three';
import type { GameScene } from './scene';
import { addStreakRewards, type StreakRewards } from './streakRewards';

// TEMPORARY: src/shared/types.ts does not exist yet (it is P3's file,
// 00 §6.1). As soon as Mohamed commits it, replace this line with:
//   import type { LocationId } from '../../shared/types';
export type LocationId = 'cafe' | 'beach' | 'chalet' | 'fair' | 'pirate' | 'castle';

const LOCATION_GLB: Record<LocationId, string> = {
  cafe: '/assets/models/loc_cafe.glb',
  beach: '/assets/models/loc_beach.glb',
  chalet: '/assets/models/loc_chalet.glb',
  fair: '/assets/models/loc_fair.glb',
  pirate: '/assets/models/loc_pirate.glb',
  castle: '/assets/models/loc_castle.glb',
};

export interface ChalkboardInfo {
  night: number;
  streak: number;
  specials: string[];
  /** The community's drink of the day (picked from `!drink` comments), if any. */
  drink?: string | undefined;
  /** The player's chosen name (PlayerState.displayName), drawn on the canvas, never as HTML. */
  server?: string | undefined;
}

export interface LoadedLocation {
  readonly decor: THREE.Group;
  readonly glassAnchor: THREE.Object3D;
  /** null if the location has no such marker. */
  readonly dialogueAnchor: THREE.Object3D | null;
  readonly streakAnchor: THREE.Object3D | null;
  placeGlass(glass: THREE.Object3D): void;
  /** Paints the chalkboard (no-op if the location has none). */
  setChalkboard(info: ChalkboardInfo): void;
  /**
   * Shows the bar-level decor up to `tier` (1 = bare bar, 5 = everything): the DECOR_T2..T5
   * groups baked into loc_<id>.glb by blender/decor_kit.py. Returns the highest tier this
   * location actually has.
   */
  setDecorTier(tier: number, animate?: boolean): number;
  /** Shows the streak rewards the player owns (PlayerState.decor ids), see streakRewards.ts. */
  setStreakRewards(decorIds: readonly string[], username?: string): void;
  dispose(): void;
}

/** Highest decor tier a location can show (DECOR_T2..DECOR_T5 in the .glb). */
export const MAX_DECOR_TIER = 5;

/**
 * Bar level → decor tier. serverLevel = 1 + floor(tips / 100) (server/night.ts), about
 * +1.3 per good night: tier 2 after the first night, the cat (tier 4) within a week,
 * the full neon bar (tier 5) after ~10 good nights.
 */
export function decorTierFor(serverLevel: number): number {
  if (serverLevel >= 12) return 5;
  if (serverLevel >= 7) return 4;
  if (serverLevel >= 4) return 3;
  if (serverLevel >= 2) return 2;
  return 1;
}

/** The server level at which `tier` unlocks (inverse of decorTierFor). */
export function levelForTier(tier: number): number {
  return [1, 1, 2, 4, 7, 12][Math.max(0, Math.min(MAX_DECOR_TIER, tier))]!;
}

/**
 * Player mode: levels cleared in a place (≥ 1★, 0 to 10) → that place's decor tier. A new
 * item every 2 levels; the full bar only after 8 levels of that place.
 *   0-1 → 1 (bare bar) · 2-3 → 2 · 4-5 → 3 · 6-7 → 4 · 8-10 → 5
 */
export function decorTierForLevels(cleared: number): number {
  const n = Math.max(0, Math.floor(cleared));
  return Math.min(MAX_DECOR_TIER, 1 + Math.floor(n / 2));
}

/** Levels to clear in a place for `tier` (inverse of decorTierForLevels): 0, 2, 4, 6, 8. */
export function levelsForTier(tier: number): number {
  return (Math.max(1, Math.min(MAX_DECOR_TIER, tier)) - 1) * 2;
}

/** Levels of `place` with at least 1★ ("cafe-01".."cafe-10" in PlayerState.stars). */
export function levelsClearedIn(stars: Readonly<Record<string, number>>, place: LocationId): number {
  return Object.entries(stars).filter(([id, n]) => id.startsWith(`${place}-`) && n >= 1).length;
}

/** The next reward line: "2 more levels → The café cat", or "Your bar is complete ✨". */
export function nextDecorLine(place: LocationId, cleared: number): string {
  const tier = decorTierForLevels(cleared);
  if (tier >= MAX_DECOR_TIER) return 'Your bar is complete ✨';
  const more = levelsForTier(tier + 1) - cleared;
  return `${more} more level${more === 1 ? '' : 's'} → ${DECOR_TIER_NAMES[place][tier - 1]}`;
}

/** What each tier adds, per location (Visit panel, "your bar grew" toast). */
export const DECOR_TIER_NAMES: Record<LocationId, [string, string, string, string]> = {
  cafe: ['Fresh flowers', 'Mirror & photos', 'The café cat', 'Neon & string lights'],
  beach: ['Cactus & pineapple', 'Shell mirror & surf photos', 'Sir Pinch the crab', 'Neon sun & lanterns'],
  chalet: ['Little pine & cocoa', 'Mountain photos & clock', 'Sleepy fireside cat', 'Neon snowflake & fairy lights'],
  fair: ['Candy jar & flowers', 'Funhouse mirror & trophy', 'The prize goldfish', 'Neon star & bunting'],
  pirate: ['Ship in a bottle & palm', 'Treasure map & brass mirror', 'Captain Polly the parrot', 'Neon anchor & lanterns'],
  castle: ['Candelabra & biting plant', 'Ancestor portrait & dark mirror', 'Midnight the black cat', 'Neon bat & ghost lights'],
};

function paintChalkboard(info: ChalkboardInfo): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 420;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1e2a26';
  g.fillRect(0, 0, c.width, c.height);
  // chalk dust smudges
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(240,236,220,${0.02 + Math.random() * 0.03})`;
    g.beginPath();
    g.ellipse(Math.random() * 512, Math.random() * 420, 30 + Math.random() * 60, 10 + Math.random() * 20, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#f3ecd0';
  g.textAlign = 'center';
  g.font = '700 44px "Trebuchet MS", sans-serif';
  g.fillText("TONIGHT'S SPECIALS", 256, 66);
  g.fillStyle = '#e0a93c';
  // "Night #24 · Nassime's shift": the player's chosen name, shrunk to fit the board
  const nightLine = info.server ? `Night #${info.night} · ${info.server}'s shift` : `Night #${info.night}`;
  let size = 26;
  g.font = `600 ${size}px "Trebuchet MS", sans-serif`;
  while (size > 16 && g.measureText(nightLine).width > 470) {
    size -= 1;
    g.font = `600 ${size}px "Trebuchet MS", sans-serif`;
  }
  g.fillText(nightLine, 256, 104);
  let y = 158;
  if (info.drink) {
    // the community's pick, in gold, above the house specials
    g.fillStyle = '#ffd27a';
    g.font = 'italic 700 25px "Trebuchet MS", sans-serif';
    const drink = info.drink.length > 26 ? `${info.drink.slice(0, 25)}…` : info.drink;
    g.fillText(`★ ${drink} ★`, 256, y - 8);
    g.font = '15px "Trebuchet MS", sans-serif';
    g.fillText("Reddit's drink of the day", 256, y + 12);
    y += 52;
  }
  g.fillStyle = '#f3ecd0';
  g.font = '28px "Trebuchet MS", sans-serif';
  info.specials.slice(0, info.drink ? 3 : 4).forEach((s, i) => g.fillText(`~ ${s} ~`, 256, y + i * 42));
  // streak tally marks (00 §1: "chalk marks on the slate board")
  g.fillStyle = '#ffb45a';
  g.font = '700 34px "Trebuchet MS", sans-serif';
  g.fillText(`🔥 ${info.streak}`, 256, 350);
  g.strokeStyle = 'rgba(243,236,208,0.85)';
  g.lineWidth = 4;
  const marks = Math.min(info.streak, 20);
  for (let i = 0; i < marks; i++) {
    const group = Math.floor(i / 5);
    const x = 256 - 120 + group * 64 + (i % 5) * 10;
    g.beginPath();
    if (i % 5 === 4) {
      g.moveTo(x - 44, 400);
      g.lineTo(x + 2, 376);
    } else {
      g.moveTo(x, 372);
      g.lineTo(x + 2, 404);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // Blender's CHALKBOARD plane faces the room: its UVs arrive mirrored.
  tex.repeat.x = -1;
  tex.offset.x = 1;
  return tex;
}

export async function loadLocation(game: GameScene, location: LocationId): Promise<LoadedLocation> {
  const url = LOCATION_GLB[location];
  const decor = await game.loadGLB(url);
  game.scene.add(decor);

  const glassAnchor = decor.getObjectByName('GLASS_ANCHOR');
  const cameraPos = decor.getObjectByName('CAMERA_POS');
  const cameraTarget = decor.getObjectByName('CAMERA_TARGET');
  if (!glassAnchor || !cameraPos || !cameraTarget) {
    throw new Error(`loc_${location}.glb: missing markers (GLASS_ANCHOR/CAMERA_POS/CAMERA_TARGET)`);
  }

  game.camera.position.copy(cameraPos.getWorldPosition(new THREE.Vector3()));
  game.camera.lookAt(cameraTarget.getWorldPosition(new THREE.Vector3()));

  // Night mood: warmth from Edison bulbs and candles, cold rim of moonlight
  // through the window, environment (glass reflections) softened to keep contrast.
  // Occlusion and grain are already baked into the .glb textures.
  const { scene, renderer } = game;
  const saved = { env: scene.environmentIntensity, tm: renderer.toneMapping, exp: renderer.toneMappingExposure };
  scene.environmentIntensity = 0.3;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const mood = new THREE.Group();
  mood.name = 'location_lights';
  // Each location has its night colour: amber café, lantern-lit pirate tavern, cold
  // greenish castle, brighter funfair.
  // Each room also gets a coloured accent light from the side, so the back wall isn't one
  // flat tone: tiki pink on the beach, fire orange in the chalet, poison green in the castle.
  const MOODS: Record<LocationId, { warm: number; warmI: number; moon: number; moonI: number; exposure: number; accent: number; accentI: number }> = {
    // café moon kept low: on its dark walnut counter a strong blue rim turned the wood lavender
    cafe: { warm: 0xffa24a, warmI: 1.6, moon: 0x8ea6ff, moonI: 0.38, exposure: 1.15, accent: 0xffb070, accentI: 0.45 },
    beach: { warm: 0xffb27a, warmI: 1.5, moon: 0x6fe0e8, moonI: 1.1, exposure: 1.12, accent: 0xff6f9f, accentI: 0.8 },
    chalet: { warm: 0xffa04a, warmI: 1.7, moon: 0x8fb4ff, moonI: 1.0, exposure: 1.12, accent: 0xff6a24, accentI: 1.1 },
    fair: { warm: 0xffd08a, warmI: 1.9, moon: 0xb4a6ff, moonI: 0.7, exposure: 1.2, accent: 0xc07aff, accentI: 0.9 },
    pirate: { warm: 0xffb054, warmI: 1.5, moon: 0x7fa8d8, moonI: 0.8, exposure: 1.1, accent: 0x4fc8ff, accentI: 0.6 },
    castle: { warm: 0xffc58a, warmI: 0.9, moon: 0x9dffc4, moonI: 1.4, exposure: 1.05, accent: 0x7cff9a, accentI: 0.9 },
  };
  const m = MOODS[location];
  renderer.toneMappingExposure = m.exposure;
  for (const x of [-0.6, -0.2, 0.2, 0.6]) {
    const bulb = new THREE.PointLight(m.warm, m.warmI, 2.6, 2);
    bulb.position.set(x, 1.22, 0.3);
    mood.add(bulb);
  }
  const key = new THREE.PointLight(m.warm, 1.4, 2.2, 2); // warmth on the counter and the glass
  key.position.set(-0.15, 0.55, -0.15);
  mood.add(key);
  const moon = new THREE.DirectionalLight(m.moon, m.moonI); // cold rim from the window
  moon.position.set(-0.33, 1.15, 0.95);
  moon.target.position.set(0.1, 0.1, 0);
  mood.add(moon, moon.target);
  // coloured accent grazing the back wall from screen right (the cabinet / neon side)
  const accent = new THREE.PointLight(m.accent, m.accentI, 1.8, 2);
  accent.position.set(-0.45, 0.55, 0.45);
  mood.add(accent);
  decor.traverse((o) => {
    if (o.name.startsWith('CANDLE_FLAME')) {
      const c = new THREE.PointLight(0xffc070, 0.35, 0.7, 2);
      c.position.copy(o.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 0.03, 0));
      mood.add(c);
    }
  });
  scene.add(mood);

  // flammes de bougie : vacillement leger (echelle + intensite emissive)
  const flames: { o: THREE.Mesh; ph: number; base: THREE.Vector3 }[] = [];
  decor.traverse((o) => {
    if (o instanceof THREE.Mesh && o.name.startsWith('CANDLE_FLAME')) {
      flames.push({ o, ph: Math.random() * 10, base: o.scale.clone() });
    }
  });
  let time = 0;
  const stopTick = flames.length
    ? game.onTick((dt) => {
        time += dt;
        for (const f of flames) {
          const n = 0.85 + 0.15 * Math.sin(time * 13 + f.ph) * Math.sin(time * 7.3 + f.ph * 2);
          f.o.scale.set(f.base.x * (0.95 + 0.05 * n), f.base.y * n, f.base.z * (0.9 + 0.2 * n));
          const m = f.o.material as THREE.MeshStandardMaterial;
          // ≤ ~2.5 keeps the flame amber under ACES (higher values burn to flat white)
          if (m.emissive) m.emissiveIntensity = 1.6 + 0.9 * n;
        }
      })
    : (): void => {};

  const board = decor.getObjectByName('CHALKBOARD') as THREE.Mesh | undefined;
  let boardTex: THREE.CanvasTexture | null = null;

  function setChalkboard(info: ChalkboardInfo): void {
    if (!board) return;
    boardTex?.dispose();
    boardTex = paintChalkboard(info);
    board.material = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: boardTex, emissiveIntensity: 0.12 });
  }

  // Neon tubes and fairy lights: a softer glow so their colour survives ACES tone mapping
  // (at the exported strength they read as white). Matched by the Blender material names.
  decor.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mt of mats) {
      if (mt instanceof THREE.MeshStandardMaterial && /^(neon_|fairy_|wisp_|lantern)/.test(mt.name)) {
        mt.emissiveIntensity = /^neon_/.test(mt.name) ? 1.05 : 1.2;
        mt.color.copy(mt.emissive);
      }
    }
  });

  // Bar-level decor groups. Default: bare bar until the caller sets the player's tier.
  const decorTiers = new Map<number, THREE.Object3D>();
  for (let t = 2; t <= MAX_DECOR_TIER; t++) {
    const group = decor.getObjectByName(`DECOR_T${t}`);
    if (group) decorTiers.set(t, group);
  }
  // "Pop": a tier that just appeared drops in from above and lands with a little bounce.
  const pops = new Map<THREE.Object3D, number>(); // group -> elapsed seconds
  const POP_SECONDS = 0.75;
  const POP_HEIGHT = 0.14;
  const bounce = (t: number): number => {
    // easeOutBounce, 0 -> 1
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  };
  const stopPop = game.onTick((dt) => {
    for (const [group, elapsed] of pops) {
      const e = elapsed + dt;
      const k = Math.min(1, e / POP_SECONDS);
      group.position.y = POP_HEIGHT * (1 - bounce(k));
      // a quick squash on landing reads as "it just arrived"
      const squash = k > 0.35 && k < 0.6 ? 1 - 0.06 * Math.sin(((k - 0.35) / 0.25) * Math.PI) : 1;
      group.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      if (k >= 1) {
        group.position.y = 0;
        group.scale.set(1, 1, 1);
        pops.delete(group);
      } else pops.set(group, e);
    }
  });

  let shownTier = 1;
  function setDecorTier(tier: number, animate = false): number {
    for (const [t, group] of decorTiers) {
      const show = t <= tier;
      if (animate && show && t > shownTier) pops.set(group, 0);
      group.visible = show;
      if (!show) {
        pops.delete(group);
        group.position.y = 0;
        group.scale.set(1, 1, 1);
      }
    }
    shownTier = tier;
    return decorTiers.size > 0 ? Math.max(1, ...decorTiers.keys()) : 1;
  }
  setDecorTier(1);

  function placeGlass(glass: THREE.Object3D): void {
    glass.position.copy(glassAnchor!.getWorldPosition(new THREE.Vector3()));
  }

  // Streak rewards (3/7/14/30 nights): small procedural pieces on the counter + a name neon.
  let rewards: StreakRewards | null = null;
  function setStreakRewards(decorIds: readonly string[], username?: string): void {
    rewards?.dispose();
    rewards = addStreakRewards(game, decorIds, username);
  }

  function dispose(): void {
    stopTick();
    stopPop();
    rewards?.dispose();
    boardTex?.dispose();
    game.scene.remove(decor);
    scene.remove(mood);
    scene.environmentIntensity = saved.env;
    renderer.toneMapping = saved.tm;
    renderer.toneMappingExposure = saved.exp;
  }

  return {
    decor,
    glassAnchor,
    dialogueAnchor: decor.getObjectByName('UI_DIALOGUE_ANCHOR') ?? null,
    streakAnchor: decor.getObjectByName('UI_STREAK_ANCHOR') ?? null,
    placeGlass,
    setChalkboard,
    setDecorTier,
    setStreakRewards,
    dispose,
  };
}
