// P2 : la boucle des routes de l'île (raccourci Château ↔ Café) et le plus court chemin.
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import * as THREE from 'three';
import { buildLoop, shortestTrip, wrap } from './mapRoutes';

const flat = { height: (): number => 1, blocks: (): boolean => false };
// an open path along three sides of a 10 x 10 square: (0,0) → (10,0) → (10,10) → (0,10)
const path = [
  [0, 0], [5, 0], [10, 0], [10, 5], [10, 10], [5, 10], [0, 10],
].map(([x, z]) => new THREE.Vector3(x, 1.05, z));

describe('map routes', () => {
  test('the open path is closed into a loop by a short cut back to the start', () => {
    const loop = buildLoop(path, flat);
    assert.ok(loop.points.length > path.length, 'short-cut points were added');
    // 30 along the path + ~10 for the short cut (pulled a little toward the centre)
    assert.ok(loop.length > 39 && loop.length < 44, `length ${loop.length}`);
    // the short cut lies on the terrain (+5 cm)
    const extra = loop.points[path.length]!;
    assert.equal(extra.y, 1.05);
  });

  test('at() walks the loop and wraps around', () => {
    const loop = buildLoop(path, flat);
    assert.ok(loop.at(2.5).distanceTo(new THREE.Vector3(2.5, 1.05, 0)) < 1e-6);
    assert.ok(loop.at(loop.length + 2.5).distanceTo(loop.at(2.5)) < 1e-6);
    assert.ok(loop.at(-1).distanceTo(loop.at(loop.length - 1)) < 1e-6);
  });

  test('a trip takes the shorter way, through the short cut when it is shorter', () => {
    const loop = buildLoop(path, flat);
    const start = 0; // (0,0)
    const end = loop.cum[path.length - 1]!; // (0,10), 30 along the path
    const t = shortestTrip(loop, start, end);
    assert.equal(t.dir, -1, 'goes backwards through the short cut');
    assert.ok(t.distance < 15, `distance ${t.distance}`);
    const fwd = shortestTrip(loop, start, loop.cum[2]!); // (10,0), 10 ahead
    assert.equal(fwd.dir, 1);
    assert.ok(Math.abs(fwd.distance - 10) < 1e-6);
  });

  test('wrap keeps any distance inside the loop', () => {
    assert.equal(wrap(12, 10), 2);
    assert.equal(wrap(-3, 10), 7);
    assert.equal(wrap(0, 10), 0);
  });
});
