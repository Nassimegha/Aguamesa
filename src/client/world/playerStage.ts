// P2 (Nassime): the small 3D character-pick scene (man / woman), behind
// the ui/playerPick.ts screen. The current decor is stowed, both characters are placed on a
// disc of warm light, and everything is put back on dispose().
import * as THREE from 'three';
import type { GameScene } from './scene';
import { loadPlayer, type Player, type PlayerLook } from './player';

export type PlayerStage = {
  /** The chosen one waves and steps into the light; the other one goes back to idle. */
  highlight(look: PlayerLook): void;
  /** Only `look` stays, a little to the side, and waves (the "What's your name?" screen). */
  solo(look: PlayerLook): void;
  /** Both characters again (back to the pick). */
  both(): void;
  dispose(): void;
};

export async function showPlayerStage(game: GameScene): Promise<PlayerStage> {
  const { scene, camera } = game;
  const [man, woman] = await Promise.all([
    loadPlayer(game, 'man', 1, { outfit: 'base', outlineWidth: 0.008 }),
    loadPlayer(game, 'woman', 1, { outfit: 'base', outlineWidth: 0.008 }),
  ]);

  const hidden: THREE.Object3D[] = [];
  for (const c of scene.children) {
    if (c.visible) {
      c.visible = false;
      hidden.push(c);
    }
  }
  const saved = { bg: scene.background, fog: scene.fog, fov: camera.fov, near: camera.near, pos: camera.position.clone(), quat: camera.quaternion.clone() };
  scene.background = new THREE.Color('#17121d');
  scene.fog = null;

  const stage = new THREE.Group();
  stage.add(new THREE.HemisphereLight(0xffe3c4, 0x2a1f2e, 1.3));
  const key = new THREE.DirectionalLight(0xffd2a0, 2.2);
  key.position.set(-1.5, 3, -2.5);
  stage.add(key);
  const rim = new THREE.DirectionalLight(0x8fb0ff, 1.2);
  rim.position.set(2, 2, 3);
  stage.add(rim);
  // a warm pool of light on the floor, like a café spotlight
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,196,120,0.55)');
  gr.addColorStop(0.6, 'rgba(255,160,90,0.18)');
  gr.addColorStop(1, 'rgba(255,160,90,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  stage.add(pool);

  // +x is screen LEFT (the camera looks toward +z): the man on the left, the woman on the right
  const spots: [Player, number][] = [[man, 0.42], [woman, -0.42]];
  for (const [p, x] of spots) {
    p.root.position.set(x, 0, 0);
    p.root.rotation.y = x > 0 ? -0.25 : 0.25;
    stage.add(p.root);
  }
  scene.add(stage);

  const frame = (): void => {
    // fit ~1.7 m of width on narrow phones, the full figures on wide screens
    const aspect = Math.max(0.3, camera.aspect);
    const halfW = 0.95;
    const dist = 3.1;
    // and at least ~1.9 m of height, so the figures stay between the title and the buttons
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(halfW / aspect, 0.95) / dist));
    camera.fov = Math.min(60, vfov);
    camera.near = 0.05;
    camera.position.set(0, 0.95, -dist);
    camera.lookAt(0, 0.62, 0);
    camera.updateProjectionMatrix();
  };
  frame();
  window.addEventListener('resize', frame);

  let chosen: PlayerLook | null = null;
  return {
    highlight(look) {
      if (chosen === look) return;
      chosen = look;
      for (const [p, x] of spots) {
        const on = p.look === look;
        p.root.position.z = on ? -0.12 : 0.08;
        p.root.rotation.y = on ? 0 : x > 0 ? -0.25 : 0.25;
        if (on) void p.playOnce('wave');
        else p.play('idle');
      }
    },
    solo(look) {
      for (const [p] of spots) {
        const on = p.look === look;
        p.root.visible = on;
        if (!on) continue;
        p.root.position.set(0, 0, -0.12);
        p.root.rotation.y = 0;
        void p.playOnce('wave');
      }
    },
    both() {
      for (const [p, x] of spots) {
        p.root.visible = true;
        p.root.position.set(x, 0, chosen === null ? 0 : p.look === chosen ? -0.12 : 0.08);
        p.root.rotation.y = p.look === chosen ? 0 : x > 0 ? -0.25 : 0.25;
      }
    },
    dispose() {
      window.removeEventListener('resize', frame);
      man.dispose();
      woman.dispose();
      scene.remove(stage);
      pool.geometry.dispose();
      pool.material.dispose();
      tex.dispose();
      for (const o of hidden) o.visible = true;
      scene.background = saved.bg;
      scene.fog = saved.fog;
      camera.fov = saved.fov;
      camera.near = saved.near;
      camera.position.copy(saved.pos);
      camera.quaternion.copy(saved.quat);
      camera.updateProjectionMatrix();
    },
  };
}
