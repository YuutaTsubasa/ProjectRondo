// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import HavokPhysics from '@babylonjs/havok';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import { createCityWorld } from '../../src/presentation/city/cityWorld';
import { createOverlook } from '../../src/presentation/city/cityOverlook';
import { createPlayer, type Player } from '../../src/presentation/babylon/playerController';
import type { FollowCamera } from '../../src/presentation/babylon/followCamera';
import { spawnCentreY } from '../../src/presentation/babylon/capsule';
import { CITY_ROUTES, citySurfaceHeight, followRoute, outsideCity, type CityRouteId } from '../../src/domain/city/cityPlan';

/** Leaves paint their texture on a canvas too, and have no collision. */
vi.mock('../../src/presentation/babylon/naturalFoliage', () => ({ createNaturalFoliage: (scene: Scene) => { const mesh = new Mesh('leaves', scene); mesh.material = new StandardMaterial('leaves', scene); return mesh; } }));
/** The aiming reticle paints a 2D canvas, which jsdom lacks; it plays no part in movement. */
vi.mock('../../src/presentation/babylon/homingReticle', () => ({ createHomingReticle: () => ({ showAt() {}, hide() {} }) }));

const DT = 1 / 60;
let engine: NullEngine, scene: Scene, player: Player;
const axis = { x: 0, y: 0 };
/** One frame of the game's own player controller against the greybox's real Havok bodies. */
function tick(): void {
  scene.onBeforeRenderObservable.notifyObservers(scene);
  scene.getPhysicsEngine()!._step(DT);
}

beforeAll(async () => {
  const bytes = await readFile(path.resolve('node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm'));
  const havok = await HavokPhysics({ wasmBinary: Uint8Array.from(bytes).buffer });
  engine = new NullEngine(); engine.getDeltaTime = () => DT * 1000;
  scene = new Scene(engine); scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(true, havok));
  createCityWorld(scene); createOverlook(scene);
  scene.getPhysicsEngine()!._step(DT);
  const follow = { planarBasis: () => ({ right: { x: 1, z: 0 }, forward: { x: 0, z: 1 } }) } as unknown as FollowCamera;
  const input = { axis: () => axis, consumeJump: () => false, consumeAttack: () => false, isWalkHeld: () => false, isDashHeld: () => false, setEnabled() {}, dispose() {} };
  player = createPlayer(scene, new TransformNode('player', scene), follow, input, { positions: [], flash() {} }, new Vector3(0, spawnCentreY(0), -50));
}, 60000);
afterAll(() => { player?.dispose(); scene?.dispose(); engine?.dispose(); });

describe('city greybox routes with the real player controller', () => {
  it.each<[CityRouteId, number, number]>([['palace', 36, 60], ['loop', 6, 130]])('runs %s without sticking or falling', (id, endHeight, limitSeconds) => {
    const route = CITY_ROUTES[id], [startX, startZ] = route[0];
    player.teleport(new Vector3(startX, spawnCentreY(citySurfaceHeight(startX, startZ, 60)!), startZ));
    let index = 1, slowFrames = 0, seconds = 0;
    for (;;) {
      const p = player.capsulePosition(), where = `${id} #${index} at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} after ${seconds.toFixed(1)}s`;
      const next = followRoute(route, index, p.x, p.z);
      if (next.done) break;
      index = next.index; axis.x = next.x; axis.y = next.z;
      tick(); seconds += DT;
      const after = player.capsulePosition();
      expect(outsideCity(after.x, after.y, after.z), where).toBe(false);
      // Feet stay on the planned surface: nobody drops off an edge or is carried up a wall.
      const surface = citySurfaceHeight(after.x, after.z, after.y + .5);
      expect(surface, where).not.toBeNull();
      expect(after.y - surface!, where).toBeLessThan(1.6);
      slowFrames = Math.hypot(after.x - p.x, after.z - p.z) < 2 * DT ? slowFrames + 1 : 0;
      expect(slowFrames, `stuck: ${where}`).toBeLessThan(60);
      expect(seconds, where).toBeLessThan(limitSeconds);
    }
    console.info(`[city greybox] ${id}: ${seconds.toFixed(1)} s`);
    expect(Math.abs(player.capsulePosition().y - endHeight - 1)).toBeLessThan(.4);
  }, 120000);

  it('keeps a runner on the aqueduct when they press against its parapet', () => {
    player.teleport(new Vector3(40, spawnCentreY(citySurfaceHeight(40, 309, 60)!), 309));
    axis.x = -.27; axis.y = -.96;
    for (let i = 0; i < 180; i++) tick();
    expect(player.capsulePosition().y).toBeGreaterThan(38);
  });

  it('keeps a runner on the 46 m overlook when they press against its railing', () => {
    player.teleport(new Vector3(-50, spawnCentreY(46), 309));
    axis.x = 0; axis.y = -1;
    for (let i = 0; i < 180; i++) tick();
    expect(player.capsulePosition().y).toBeGreaterThan(46.5);
  });

  it('walks through the overlook temple between its columns, and is stopped by a column and a flower bed', () => {
    const run = (x: number, z: number, dx: number, dz: number) => { player.teleport(new Vector3(x, spawnCentreY(46), z)); axis.x = dx; axis.y = dz; for (let i = 0; i < 150; i++) tick(); return player.capsulePosition(); };
    const through = run(-34, 321, -1, 0);
    expect(through.x).toBeLessThan(-51); expect(Math.abs(through.y - 47)).toBeLessThan(.4);
    const a = Math.PI / 8, column = run(-46, 321, Math.cos(a), Math.sin(a));
    expect(Math.hypot(column.x + 46, column.z - 321)).toBeLessThan(4.4);
    const bed = run(-37, 330, -Math.SQRT1_2, -Math.SQRT1_2);
    expect(Math.hypot(bed.x + 46, bed.z - 321)).toBeGreaterThan(8);
  });

  it('stands on the valley floor under the aqueduct, not on the deck above', () => {
    const floor = citySurfaceHeight(40, 309, 20)!;
    expect(floor).toBeLessThan(15);
    player.teleport(new Vector3(40, spawnCentreY(floor), 309));
    axis.x = axis.y = 0;
    for (let i = 0; i < 60; i++) tick();
    expect(Math.abs(player.capsulePosition().y - floor - 1)).toBeLessThan(.4);
  });
});
