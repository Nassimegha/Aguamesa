// Streak rewards in the bar (00 §1: "a decor item (3), the golden glass (7), a badge (14), a neon sign
// with your name (30)"). The server appends the reward ids to PlayerState.decor on the night a
// milestone is reached (src/server/streak.ts REWARD_BY_MILESTONE); here they become things you
// can see on the counter of every bar, in front of the customer, inside the phone frame.
//
// Built from Three.js primitives (no extra .glb to download): they are small, and the 30-night
// neon needs the player's name painted at runtime anyway.
import * as THREE from 'three';
import type { GameScene } from './scene';

/** Same ids as src/server/streak.ts REWARD_BY_MILESTONE (the client can't import server code). */
export const STREAK_REWARD_IDS = {
  3: 'reward_cafe_deco_3',
  7: 'reward_golden_glass_7',
  14: 'reward_flair_badge_14',
  30: 'reward_neon_sign_30',
} as const;

export const STREAK_REWARD_NAMES: Record<keyof typeof STREAK_REWARD_IDS, string> = {
  3: 'the flame trophy',
  7: 'the golden glass',
  14: 'the 14-night medal',
  30: 'a neon sign with your name',
};

/** Front right of the counter, clear of the glass (origin), customers (+x) and pets (back right). */
const REWARD_CORNER = { x: -0.15, z: -0.06 };

export interface StreakRewards {
  readonly root: THREE.Group;
  dispose(): void;
}

const lathe = (profile: [number, number][], material: THREE.Material, segments = 20): THREE.Mesh =>
  new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), material);

function flameTrophy(): { group: THREE.Group; flame: THREE.Object3D } {
  const bronze = new THREE.MeshStandardMaterial({ color: 0xc8823e, metalness: 1, roughness: 0.32 });
  const g = new THREE.Group();
  const cup = lathe(
    [[0, 0], [0.022, 0], [0.022, 0.008], [0.008, 0.014], [0.006, 0.034], [0.024, 0.05], [0.028, 0.075], [0.026, 0.077]],
    bronze,
  );
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.014, 0.04, 10),
    new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff7a1a, emissiveIntensity: 2 }),
  );
  flame.position.y = 0.095;
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(0.007, 0.022, 8),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffd060, emissiveIntensity: 2.2 }),
  );
  core.position.y = 0.09;
  g.add(cup, flame, core);
  return { group: g, flame };
}

function goldenGlass(): THREE.Object3D {
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c44e, metalness: 1, roughness: 0.18 });
  return lathe(
    [[0, 0], [0.03, 0], [0.03, 0.006], [0.006, 0.012], [0.005, 0.05], [0.012, 0.056], [0.034, 0.075], [0.04, 0.12], [0.037, 0.121]],
    gold,
    24,
  );
}

function medal(): THREE.Object3D {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const grad = x.createRadialGradient(64, 54, 8, 64, 64, 64);
  grad.addColorStop(0, '#fff3c4');
  grad.addColorStop(1, '#d9a845');
  x.fillStyle = grad;
  x.beginPath();
  x.arc(64, 64, 62, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#8a5a1a';
  x.lineWidth = 5;
  x.beginPath();
  x.arc(64, 64, 52, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = '#8a3a12';
  x.textAlign = 'center';
  x.font = '700 46px "Trebuchet MS", sans-serif';
  x.fillText('14', 64, 70);
  x.font = '22px sans-serif';
  x.fillText('🔥', 64, 100);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.034, 32),
    new THREE.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.35 }),
  );
  face.rotation.y = Math.PI; // face the camera (it looks toward +z)
  face.position.set(0, 0.06, -0.004);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.034, 0.004, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0xd9a845, metalness: 1, roughness: 0.3 }),
  );
  rim.position.set(0, 0.06, 0);
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x2e5fb8, roughness: 0.8, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.05), ribbonMat);
    ribbon.position.set(s * 0.012, 0.11, 0.002);
    ribbon.rotation.z = s * 0.25;
    g.add(ribbon);
  }
  // a little easel behind it
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3420, roughness: 0.8 });
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.1, 0.005), wood);
    leg.position.set(s * 0.02, 0.045, 0.012);
    leg.rotation.x = -0.25;
    g.add(leg);
  }
  g.add(face, rim);
  return g;
}

function nameNeon(username: string): THREE.Object3D {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#120d18';
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = 'rgba(255,255,255,0.12)';
  x.lineWidth = 4;
  x.strokeRect(6, 6, c.width - 12, c.height - 12);
  const name = username.length > 16 ? `${username.slice(0, 15)}…` : username;
  const size = Math.min(64, Math.floor(820 / Math.max(6, name.length + 2)));
  x.font = `italic 700 ${size}px "Trebuchet MS", sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (const [blur, color] of [[28, '#ff3f9a'], [12, '#ff5fa8'], [0, '#ffe6f2']] as const) {
    x.shadowBlur = blur;
    x.shadowColor = '#ff3f9a';
    x.fillStyle = color;
    x.fillText(`★ ${name} ★`, 256, 66);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.1),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.1, roughness: 0.6 }),
  );
  sign.rotation.y = Math.PI;
  g.add(sign);
  const chain = new THREE.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.8, roughness: 0.5 });
  for (const s of [-1, 1]) {
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.3, 5), chain);
    c2.position.set(s * 0.17, 0.2, 0);
    g.add(c2);
  }
  const glow = new THREE.PointLight(0xff5fa8, 0.6, 0.9, 2);
  glow.position.set(0, -0.02, -0.08);
  g.add(glow);
  return g;
}

/**
 * Adds the rewards the player owns. Three.js coordinates of a location: glass at the origin,
 * counter top at y = 0, camera at z ≈ -0.8 looking toward +z, +x = screen left.
 */
export function addStreakRewards(game: GameScene, decorIds: readonly string[], username = 'you'): StreakRewards {
  const owned = new Set(decorIds);
  const root = new THREE.Group();
  root.name = 'streak_rewards';
  let flame: THREE.Object3D | null = null;

  // A little trophy corner at the front right of the counter (screen right). Customers always
  // stand on the left of the glass (roster.ts spotFor) and the pets sit further back on the
  // right, so nothing here ever covers a body or the fill line.
  if (owned.has(STREAK_REWARD_IDS[3])) {
    const t = flameTrophy();
    t.group.position.set(REWARD_CORNER.x - 0.075, 0, REWARD_CORNER.z + 0.02);
    flame = t.flame;
    root.add(t.group);
  }
  if (owned.has(STREAK_REWARD_IDS[7])) {
    const glass = goldenGlass();
    glass.position.set(REWARD_CORNER.x + 0.03, 0, REWARD_CORNER.z - 0.05);
    glass.scale.setScalar(0.85);
    root.add(glass);
  }
  if (owned.has(STREAK_REWARD_IDS[14])) {
    const m = medal();
    m.position.set(REWARD_CORNER.x - 0.02, 0, REWARD_CORNER.z + 0.17);
    m.rotation.y = -0.3; // turned toward the camera (it sits right of centre)
    root.add(m);
  }
  if (owned.has(STREAK_REWARD_IDS[30])) {
    const n = nameNeon(username);
    n.position.set(0.12, 1.0, 0.62);
    root.add(n);
  }
  game.scene.add(root);

  let time = 0;
  const stop = flame
    ? game.onTick((dt) => {
        time += dt;
        const k = 0.9 + 0.1 * Math.sin(time * 11) * Math.sin(time * 6.3);
        flame!.scale.set(1, k, 1);
      })
    : (): void => {};

  return {
    root,
    dispose() {
      stop();
      game.scene.remove(root);
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) m.map?.dispose();
            m.dispose();
          }
        }
      });
    },
  };
}
