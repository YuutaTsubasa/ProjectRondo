import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { DreamScene } from '../../domain/speed/speedStage';
import type { TownModel } from '../city/townModels';
import { createMasonry } from '../babylon/masonry';
import { SPEED_SEA_Y, type SpeedKit } from './speedKit';
import { merge } from './speedMerge';
import { circledTower, type SceneryModels } from './speedScenery';

/** The same scatter every time: a number in [0, 1) for each seed. */
export const hash = (seed: number) => { const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
/** How far apart the houses along a street stand, past their own width. */
const ALLEY = 1.4;
/** How far before and after a side-on stretch the camera is still swinging round to the right. */
export const SWING = 45;

/**
 * A dream of the white city, laid out along the route: houses lining its streets, quays and harbour houses on the sea
 * beside it, a cliff behind its side-on climb, brackets holding the climb round the tower to the tower's wall, and
 * pieces of the city floating in the haze all around. A ring of light at the start is the way in.
 */
export function dressDream(kit: SpeedKit, models: SceneryModels): void {
  const { scene, stage, palace, place, box, centre } = kit, scenes = stage.scenes ?? [];
  const sceneAt = (s: number): DreamScene => [...scenes].reverse().find(([from]) => s >= from)?.[1] ?? 'street';
  const rock = createMasonry(scene, 'wall');
  rock.albedoColor = Color3.FromHexString('#cfc3bd').toLinearSpace();
  // Not the road's own paving, which keeps the UVs it is laid with: these take the stone's world-space mapping.
  const quay = createMasonry(scene, 'paving');
  quay.name = 'dream-quay';
  quay.albedoColor = Color3.FromHexString('#d8cfc2').toLinearSpace();
  const plank = kit.paint('dream-plank', '#9a7a56', 0), glow = kit.paint('dream-glow', '#ffd9f0', 1.4);
  const [house, shop, harbourHouse] = models.street ?? [models.townhouse, models.villa, models.townhouse];
  const houses: readonly TownModel[] = [models.townhouse, house, shop, models.villa, models.townhouse, shop];
  const moss = kit.paint('dream-moss', '#a7b98c', 0), trim = palace.light;
  /**
   * A piece of the city torn loose: a paved top with a kerb of light stone, over rock that narrows downward in uneven,
   * turned layers, with a stone or two still hanging below it.
   */
  const islandOf = (x: number, y: number, z: number, radius: number, seed: number): Mesh[] => {
    const parts: Mesh[] = [], at = (mesh: Mesh, dx: number, dy: number, dz: number, turn: number) => { mesh.position.set(x + dx, y + dy, z + dz); mesh.rotation.y = turn; parts.push(mesh); return mesh; };
    const turn = hash(seed + .7) * 6;
    at(CreateCylinder('dream-island-top', { diameter: radius * 2 - .2, height: .4, tessellation: 9 }, scene), 0, 0, 0, turn).material = quay;
    at(CreateCylinder('dream-island-kerb', { diameter: radius * 2 + .2, height: .5, tessellation: 9 }, scene), 0, -.4, 0, turn).material = trim;
    if (hash(seed + .4) > .4) at(CreateCylinder('dream-island-lawn', { diameter: radius * 1.1, height: .2, tessellation: 7 }, scene), radius * .3, .25, -radius * .2, turn).material = moss;
    // Layers of rock, each narrower, deeper and a little off the last.
    let top = -.65, width = radius * 2;
    for (let k = 0; k < 3; k++) {
      const tall = radius * (.45 + hash(seed + k) * .3), narrow = width * (.55 + hash(seed + k + .3) * .15);
      const drift = radius * .12 * k, a = hash(seed + k + .6) * 6;
      at(CreateCylinder('dream-island-rock', { diameterTop: width, diameterBottom: narrow, height: tall, tessellation: 7 }, scene), Math.sin(a) * drift, top - tall / 2, Math.cos(a) * drift, turn + k).material = rock;
      top -= tall; width = narrow;
    }
    for (let k = 0; k < 2; k++) if (hash(seed + k + 2) > .35) {
      const size = radius * (.15 + hash(seed + k + 2.5) * .15), a = hash(seed + k + 2.8) * 6;
      at(CreateCylinder('dream-island-stone', { diameterTop: size * 2, diameterBottom: size * .4, height: size * 2, tessellation: 6 }, scene), Math.sin(a) * radius * .8, top - size * (2 + k * 2), Math.cos(a) * radius * .8, a).material = rock;
    }
    return parts;
  };
  /** Far enough from every part of the route. */
  const clear = (x: number, z: number, room: number) => !centre.some(p => Math.hypot(p.x - x, p.z - z) < room);
  /** Whatever the haze may hide once the camera is far enough away. */
  const hazed: AbstractMesh[] = [];
  /** Every part, merged by material and by stretch of route, so far stretches can be left out of the shadows. */
  const parts = new Map<number, Mesh[]>(), add = (s: number, ...meshes: Mesh[]) => {
    const key = Math.floor(s / 80);
    (parts.get(key) ?? parts.set(key, []).get(key)!).push(...meshes);
  };

  // The streets: a row of houses on each side, standing on the paving's own level; side-on, the far row rises behind
  // the knight and the near one sinks below the road, so the camera looks across rooftops.
  for (const road of stage.roads) for (const side of [-1, 1]) {
    for (let s = road.from + 3; s < road.to - 3;) {
      if (sceneAt(s) !== 'street') { s += 10; continue; }
      const seed = s * 7.1 + side, model = houses[Math.floor(hash(seed) * houses.length)], height = 9 + hash(seed + 1) * 6;
      const wide = model.width * height, deep = model.depth * height, at = stage.at(s + wide / 2);
      if (s + wide > road.to) break;
      const flat = stage.side(s), d = side * (road.half + 1.2 + deep / 2), yaw = at.heading + side * Math.PI / 2;
      // The camera swings out to the right as a side-on stretch begins or ends: a full-height house there would hold it.
      // Nor may one stand between another part's side-on camera and the knight, as round the tower below the crown.
      const spot = stage.position(s + wide / 2, d, 0);
      if ((side > 0 && !flat && [-SWING, wide + SWING].some(k => stage.side(s + k)))
        || centre.some(c => Math.abs(c.s - s) > SWING && stage.side(c.s) && Math.hypot(c.x - spot.x, c.z - spot.z) < SWING)) { s += wide + ALLEY; continue; }
      const base = !flat ? -.4 : side < 0 ? -height * .45 : -height - 3;
      const p = stage.position(s + wide / 2, d, at.y + base);
      hazed.push(model.place(p.x, p.y, p.z, height, yaw));
      // The block of the street it stands on, hanging in the air.
      const under = 6 + hash(seed + 2) * 10, block = box(deep + 1.2, under, wide + ALLEY, rock);
      add(s, place(block, s + wide / 2, side * (road.half + (deep + 1.2) / 2), base - under / 2));
      if (!flat) add(s, place(box(1.2, .3, wide + ALLEY, quay), s + wide / 2, side * (road.half + .6), -.15));
      s += wide + ALLEY;
    }
  }

  // The harbour: quays on the sea off both sides, each with a harbour house or two and a short pier.
  for (let s = 20, i = 0; s < stage.length; s += 45, i++) {
    if (sceneAt(s) !== 'harbour') continue;
    const side = i % 2 ? 1 : -1, at = stage.at(s), d = side * (30 + hash(s) * 30), p = stage.position(s, d, 0);
    if (!clear(p.x, p.z, 24)) continue;
    const sea = SPEED_SEA_Y - at.y;
    add(s, place(box(22, 4, 16, quay), s, d, sea + 1), place(box(3, 1, 14, plank), s, d - side * 13, sea + 2.6));
    for (const k of [-1, 1]) if (hash(s + k) > .3) {
      const height = 8 + hash(s + k * 3) * 4, q = stage.position(s + k * 5, d + side * 2, at.y + sea + 3);
      hazed.push(harbourHouse.place(q.x, q.y, q.z, height, at.heading - side * Math.PI / 2));
    }
  }

  // The cliffs: a wall of rock behind the side-on climb, in steps of uneven height, low enough that the sky still shows
  // over it, with a house on some of its tops. None stands where another part of the route, or its camera, passes.
  for (let s = 0; s < stage.length; s += 14) {
    // Nor where a push-block room stands on the route.
    if (sceneAt(s) !== 'cliff' || stage.doors.some(r => s > r.s - 12 && s < r.s + r.length + 12)) continue;
    const at = stage.at(s), half = stage.laneHalf(s), top = 2 + hash(s * .37) * 8, deep = 18 + hash(s * .91) * 14, sea = SPEED_SEA_Y - at.y;
    const middle = stage.position(s, -(half + 1 + deep / 2), 0);
    if (centre.some(p => Math.abs(p.s - s) > 40 && Math.hypot(p.x - middle.x, p.z - middle.z) < deep / 2 + 36)) continue;
    add(s, place(box(deep, top - sea, 16, rock), s, -(half + 1 + deep / 2), (top + sea) / 2));
    // A ledge of strata part way down, and a paved or grassy top a little wider than the rock.
    const band = sea + (top - sea) * (.45 + hash(s * .13) * .3);
    add(s, place(box(deep + .8, 1.2, 16.6, rock), s, -(half + 1 + deep / 2) - .4, band));
    add(s, place(box(deep + 1.2, .5, 16.8, hash(s * .53) > .5 ? moss : quay), s, -(half + 1 + deep / 2), top + .25));
    if (hash(s * 1.7) > .55) {
      const height = 9 + hash(s) * 5, p = stage.position(s, -(half + 1 + deep / 2), at.y + top);
      hazed.push(models.villa.place(p.x, p.y, p.z, height, at.heading + Math.PI / 2));
    }
  }

  // Round the tower, a bracket every few metres carries the climb from the tower's wall.
  const tower = circledTower(stage);
  if (tower) for (let s = stage.circled![0]; s < stage.circled![1]; s += 4) {
    if (!stage.roadAt(s)) continue;
    const half = stage.laneHalf(s), reach = tower.radius - half - tower.half + .6;
    add(s, place(box(reach, 1, .8, palace.light), s, -(half + reach / 2 - .3), -1.1), place(box(reach * .7, .5, .5, palace.gold), s, -(half + reach * .35 - .3), -1.9));
  }
  // Belts of light stone and gold round the tower, a storey apart, so its height reads as it is climbed.
  if (tower) {
    const [from, to] = stage.circled!, low = stage.at(from).y - 14, high = stage.at(to).y + 4;
    for (let y = low, k = 0; y < high; y += 7, k++) {
      const belt = CreateCylinder('dream-tower-belt', { diameter: tower.half * 2 + .7, height: k % 2 ? .45 : .9, tessellation: 48 }, scene);
      belt.material = k % 2 ? palace.gold : trim; belt.position.set(tower.x, y, tower.z);
      add(from + (to - from) * k / ((high - low) / 7), belt);
    }
  }

  // Pieces of the city adrift in the haze: an island of rock with a house or a tower on it, well clear of the route.
  for (let s = 30, i = 0; s < stage.length; s += 60, i++) {
    const side = i % 2 ? 1 : -1, at = stage.at(s), d = side * (60 + hash(i) * 110), lift = (hash(i + .5) - .35) * 60, p = stage.position(s, d, at.y + lift);
    if (!clear(p.x, p.z, 40)) continue;
    const radius = 7 + hash(i + .2) * 9;
    add(s, ...islandOf(p.x, p.y, p.z, radius, i));
    const model = i % 5 === 2 ? models.tower : houses[i % houses.length], height = model === models.tower ? radius * 2.2 : radius * .9;
    hazed.push(model.place(p.x, p.y + .2, p.z, height, hash(i + .9) * 6));
  }

  // The way in: a ring of light the knight runs out of.
  const ring = CreateTorus('dream-portal', { diameter: 10, thickness: .45, tessellation: 48 }, scene);
  ring.material = glow; ring.rotation.x = Math.PI / 2; ring.bakeCurrentTransformIntoVertices();
  place(ring, 1, 0, 4.6);

  for (const [key, meshes] of parts) for (const mesh of merge(`dream-${key}`, meshes)) {
    mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s: key * 80 + 40, mesh });
    hazed.push(mesh);
  }
  // The course's own road, rails, launchers, gatehouses, balustrades and sea towers, built before the dream, fade into the same haze.
  hazed.push(...scene.meshes.filter(mesh => /^speed-(road|rails|launcher|gate-|balusters|tower)/.test(mesh.name) && mesh.isWorldMatrixFrozen));
  hideInHaze(scene, hazed);
}

/** Past this, the dream's haze has swallowed whatever stands there (under 3% of it shows through). */
export const HAZE = 850;
/** How far the camera moves before what the haze hides is looked at again. */
const HAZE_STEP = 15;
/**
 * Leaves out of the frame whatever stands deep in the haze: several hundred houses and blocks line the route, and
 * every one the scene still has to consider costs time each frame though nothing of it shows.
 */
export function hideInHaze(scene: Scene, meshes: readonly AbstractMesh[], haze = HAZE): void {
  const spheres = meshes.map(mesh => { const { centerWorld, radiusWorld } = mesh.getBoundingInfo().boundingSphere; return { mesh, x: centerWorld.x, y: centerWorld.y, z: centerWorld.z, r: radiusWorld }; });
  let x = Infinity, y = Infinity, z = Infinity;
  const observer = scene.onBeforeRenderObservable.add(() => {
    const eye = scene.activeCamera?.globalPosition;
    if (!eye || Math.hypot(eye.x - x, eye.y - y, eye.z - z) < HAZE_STEP) return;
    x = eye.x; y = eye.y; z = eye.z;
    for (const s of spheres) s.mesh.setEnabled(Math.hypot(s.x - x, s.y - y, s.z - z) - s.r < haze + HAZE_STEP);
  });
  scene.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(observer));
}
