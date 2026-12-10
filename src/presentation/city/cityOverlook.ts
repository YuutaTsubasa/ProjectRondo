import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { CITY_TERRACES, circle, type PlanPoint } from '../../domain/city/cityPlan';
import { createNaturalFoliage } from '../babylon/naturalFoliage';
import { applyWind } from '../babylon/wind';
import { createFinish, linear } from './cityBuildings';
import { createFinishMeshes } from './cityWorld';
import { face, prism, quad, walls, type P3, type Rgb, type Triangles } from './cityGeometry';
import { TELESCOPES } from '../../domain/city/telescopes';
import { FLAGS, FLOWER_BEDS, ROTUNDA, SPRING } from './cityPlaces';

const STONE = linear('#d9cfbd'), WHITE = linear('#ece5d7'), GOLD = linear('#c39c4e'), BLUE = linear('#2f5f9e'), DOME = linear('#4f7fb4'), IRON = linear('#39434c'), BRASS = linear('#b5873c'), WATER = linear('#8fc3d6'), SOIL = linear('#4b3c2c'), SHADE = linear('#9c917e');
const BLOOMS = ['#f4f0e6', '#6f8fd8', '#e7b93f', '#dc7f8e'].map(linear);
const Y = CITY_TERRACES.find(t => t.id === 'north-overlook')!.y;
const SIDES = 24, COLUMN_RING = 4.4, COLUMN_TOP = 4.7;

/** A round bar between two points, wider at one end if wanted. */
function tube(into: Triangles, a: P3, b: P3, from: number, to: number, color: Rgb): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], length = Math.hypot(...d), [dx, dy, dz] = d.map(v => v / length), flat = Math.hypot(dx, dz);
  const u: P3 = flat < 1e-6 ? [1, 0, 0] : [dz / flat, 0, -dx / flat], v: P3 = [dy * u[2], dz * u[0] - dx * u[2], -dy * u[0]];
  const way = (i: number): P3 => { const t = i / 10 * Math.PI * 2; return [0, 1, 2].map(k => u[k] * Math.cos(t) + v[k] * Math.sin(t)) as unknown as P3; };
  const at = (p: P3, r: number, i: number): P3 => [0, 1, 2].map(k => p[k] + way(i)[k] * r) as unknown as P3;
  for (let i = 0; i < 10; i++) {
    quad(into, at(a, from, i), at(a, from, i + 1), at(b, to, i + 1), at(b, to, i), way(i + .5), color);
    face(into, a, at(a, from, i), at(a, from, i + 1), [-dx, -dy, -dz], color); face(into, b, at(b, to, i), at(b, to, i + 1), [dx, dy, dz], color);
  }
}

/** An open temple under a blue dome, seen from all over the town. A wind rose lies on its floor. */
function rotunda(finish: ReturnType<typeof createFinish>): void {
  const [x, z] = ROTUNDA, { plain, slate, wall } = finish, ring = (r: number) => circle(x, z, r, SIDES);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2, cx = x + Math.cos(a) * COLUMN_RING, cz = z + Math.sin(a) * COLUMN_RING;
    prism(plain, circle(cx, cz, .52, 8), Y, Y + .3, STONE, STONE); prism(plain, circle(cx, cz, .42, 12), Y, Y + .42, WHITE, WHITE);
    walls(plain, circle(cx, cz, .27, 12), Y + COLUMN_TOP - .4, circle(cx, cz, .33, 12), Y + .4, WHITE);
    prism(plain, circle(cx, cz, .36, 12), Y + COLUMN_TOP - .5, Y + COLUMN_TOP - .4, GOLD, GOLD); prism(plain, circle(cx, cz, .46, 8), Y + COLUMN_TOP - .3, Y + COLUMN_TOP, STONE, STONE);
    walls(plain, circle(cx, cz, .46, 8), Y + COLUMN_TOP - .3, circle(cx, cz, .3, 8), Y + COLUMN_TOP - .4, WHITE);
  }
  /** A band round the top: outer and inner face, top and underside. */
  const band = (inner: number, outer: number, from: number, to: number, into: Triangles, color: Rgb) => {
    const o = ring(outer), n = ring(inner);
    o.forEach((p, i) => {
      const j = (i + 1) % SIDES, q = o[j], a = n[i], b = n[j], out: P3 = [p[0] + q[0] - 2 * x, 0, p[1] + q[1] - 2 * z];
      quad(into, [p[0], to, p[1]], [q[0], to, q[1]], [q[0], from, q[1]], [p[0], from, p[1]], out, color);
      quad(into, [a[0], to, a[1]], [b[0], to, b[1]], [b[0], from, b[1]], [a[0], from, a[1]], [-out[0], 0, -out[2]], color);
      for (const [y, up] of [[to, 1], [from, -1]]) quad(into, [p[0], y, p[1]], [q[0], y, q[1]], [b[0], y, b[1]], [a[0], y, a[1]], [0, up, 0], color);
    });
  };
  const top = Y + COLUMN_TOP;
  band(COLUMN_RING - .5, COLUMN_RING + .5, top, top + .7, wall, STONE); band(COLUMN_RING - .55, COLUMN_RING + .58, top + .12, top + .2, plain, GOLD); band(COLUMN_RING - .5, COLUMN_RING + .85, top + .7, top + .95, plain, WHITE);
  band(COLUMN_RING - .6, COLUMN_RING + .2, top + .95, top + 1.45, plain, WHITE);
  const ROWS = 7, base = top + 1.45, shell = (r: number, rise: number, into: Triangles, side: 1 | -1, color: Rgb) => {
    for (let k = 0; k < ROWS; k++) {
      const at = (row: number) => { const a = row / ROWS * Math.PI / 2 * .94; return [ring(Math.cos(a) * r), base + Math.sin(a) * rise] as const; }, [low, y] = at(k), [high, up] = at(k + 1), lean = Math.sin((k + .5) / ROWS * Math.PI / 2);
      low.forEach((p, i) => { const j = (i + 1) % SIDES, q = low[j], a = high[i], b = high[j], mx = (p[0] + q[0]) / 2 - x, mz = (p[1] + q[1]) / 2 - z; quad(into, [p[0], y, p[1]], [q[0], y, q[1]], [b[0], up, b[1]], [a[0], up, a[1]], [mx * side, lean * r * side, mz * side], color); });
    }
  };
  shell(COLUMN_RING + .1, 3.6, slate, 1, DOME); shell(COLUMN_RING - .6, 3.2, plain, -1, WHITE);
  const tip = base + 3.5;
  prism(plain, circle(x, z, .62, 12), tip - .15, tip + .2, WHITE, WHITE); prism(plain, circle(x, z, .42, 8), tip + .2, tip + .9, WHITE, WHITE); walls(plain, circle(x, z, .05, 8), tip + 2.6, circle(x, z, .5, 8), tip + .9, GOLD);
}
/** Eight points, the long ones to the compass; north's is gold. */
function windRose(into: Triangles): void {
  const [x, z] = ROTUNDA, lift = Y + .038, at = (a: number, r: number, y = lift): P3 => [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, b = (i + 1) / 48 * Math.PI * 2; quad(into, at(a, 3.3), at(b, 3.3), at(b, 3.5), at(a, 3.5), [0, 1, 0], GOLD); face(into, [x, lift - .012, z], at(a, 3.3, lift - .012), at(b, 3.3, lift - .012), [0, 1, 0], SHADE); }
  for (const [first, long, waist, y] of [[1, 2.2, .75, lift], [0, 3.1, .8, lift + .012]] as const) for (let i = first; i < 8; i += 2) {
    const a = i / 8 * Math.PI * 2;
    for (const side of [-1, 1]) face(into, [x, y, z], at(a, long, y), at(a + side * Math.PI / 8, waist, y), [0, 1, 0], side > 0 ? WHITE : i === 0 ? GOLD : first ? STONE : BLUE);
  }
}

/** A wall with three spouts over a half-round basin: the spring that feeds the aqueduct. Faces south. */
function spring({ plain, wall }: ReturnType<typeof createFinish>): void {
  const [x, z] = SPRING, box = (u: number, v: number, w: number, d: number, from: number, to: number, color: Rgb, into = plain) => prism(into, [[x + u - w / 2, z + v - d / 2], [x + u + w / 2, z + v - d / 2], [x + u + w / 2, z + v + d / 2], [x + u - w / 2, z + v + d / 2]], Y + from, Y + to, color, color);
  box(0, .35, 7, .7, 0, 2.9, STONE, wall); box(0, .35, 7.4, 1, 2.9, 3.15, WHITE); box(0, .3, 7.3, .9, 0, .3, STONE);
  for (const u of [-3.4, -1.25, 1.25, 3.4]) { box(u, .02, .42, .3, 0, 2.9, WHITE); box(u, 0, .54, .4, 2.6, 2.75, GOLD); }
  // A gable over the middle.
  for (const [v, side] of [[-.15, -1], [.85, 1]]) face(plain, [x - 3.7, Y + 3.15, z + v], [x + 3.7, Y + 3.15, z + v], [x, Y + 4.3, z + v], [0, 0, side], WHITE);
  for (const side of [-1, 1]) quad(plain, [x + side * 3.7, Y + 3.15, z - .15], [x + side * 3.7, Y + 3.15, z + .85], [x, Y + 4.3, z + .85], [x, Y + 4.3, z - .15], [side, 1, 0], BLUE);
  tube(plain, [x, Y + 3.62, z - .14], [x, Y + 3.62, z - .24], .28, .24, GOLD);
  const bowl = (r: number): PlanPoint[] => Array.from({ length: 17 }, (_, i) => [x + Math.cos(i / 16 * Math.PI) * r, z - .1 - Math.sin(i / 16 * Math.PI) * r * .8] as const);
  prism(plain, bowl(3.5), Y, Y + .16, STONE, STONE); prism(plain, bowl(3.2), Y, Y + .62, WHITE, WHITE); prism(plain, bowl(2.85), Y, Y + .645, WATER, WATER);
  for (const u of SPOUTS) { tube(plain, [x + u, Y + 1.75, z - .02], [x + u, Y + 1.75, z - .12], .26, .22, GOLD); tube(plain, [x + u, Y + 1.72, z - .1], [x + u, Y + 1.66, z - .42], .07, .08, BRASS); }
}
const SPOUTS = [-2.2, 0, 2.2];
function springWater(scene: Scene): void {
  const water = createFinish(), [x, z] = SPRING;
  for (const turn of [0, Math.PI / 2]) for (let k = 0; k < 6; k++) {
    const at = (t: number, side: number): P3 => { const w = .07 + t * .05; return [Math.cos(turn) * w * side, -1.02 * t * t, -.55 * t + Math.sin(turn) * w * side]; };
    quad(water.plain, at(k / 6, -1), at(k / 6, 1), at((k + 1) / 6, 1), at((k + 1) / 6, -1), [Math.sin(turn), .3, -Math.cos(turn)], WHITE);
  }
  const [template] = createFinishMeshes(scene, 'city-spring-water', water), spray = new StandardMaterial('city-spring-spray', scene);
  spray.disableLighting = true; spray.emissiveColor.set(.82, .93, .97); spray.alpha = .6; spray.backFaceCulling = false;
  template.material = spray; template.unfreezeWorldMatrix(); template.isVisible = false;
  const jets = SPOUTS.map((u, i) => { const jet = template.createInstance(`city-spring-jet-${i}`); jet.position.set(x + u, Y + 1.66, z - .42); jet.isPickable = false; return jet; });
  let time = 0;
  scene.onBeforeRenderObservable.add(() => { time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000); jets.forEach((jet, i) => { jet.scaling.x = 1 + Math.sin(time * 13 + i * 2) * .16; jet.scaling.z = 1 + Math.sin(time * 4 + i * 1.7) * .05; }); });
}

/** Beds curved round the temple, with a kerb, leaves and flowers. */
function flowerBeds(scene: Scene, into: Triangles): Mesh {
  const [x, z] = ROTUNDA, patches: { center: [number, number, number]; radius: [number, number, number]; sprays: number }[] = [];
  for (const { angle, half, inner, outer } of FLOWER_BEDS) {
    const bed = (grow: number): PlanPoint[] => [inner - grow, outer + grow].flatMap((r, row) => Array.from({ length: 9 }, (_, i): PlanPoint => { const t = row ? 1 - i / 4 : i / 4 - 1, a = angle + t * (half + grow / r); return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }));
    prism(into, bed(0), Y, Y + .38, WHITE, WHITE); prism(into, bed(-.16), Y, Y + .41, SOIL, SOIL);
    for (let i = 0; i < 7; i++) { const a = angle + (i / 3 - 1) * half * .84, r = (inner + outer) / 2; patches.push({ center: [x + Math.cos(a) * r, Y + .56, z + Math.sin(a) * r], radius: [.5, .22, .5], sprays: 60 }); }
    for (let i = 0; i < 60; i++) {
      const a = angle + (i * .7548777 % 1 * 2 - 1) * half * .88, r = inner + .28 + i * .5698403 % 1 * (outer - inner - .56), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = Y + .62 + i * .37 % 1 * .14, color = BLOOMS[i % 7 % 4];
      walls(into, circle(px, pz, .085, 6), y + .05, circle(px, pz, .02, 6), y - .05, color); walls(into, circle(px, pz, .03, 6), y + .08, circle(px, pz, .085, 6), y + .05, color);
    }
  }
  const leaves = createNaturalFoliage(scene, 'city-overlook-leaves', patches, 463);
  (leaves.material as StandardMaterial).diffuseColor.set(.66, .74, .6); leaves.isPickable = false; applyWind(leaves.material!, 12, .03);
  return leaves;
}

/** Brass telescopes on the railing, pointed at `yaw` and a little down. */
function telescope(into: Triangles, x: number, z: number, yaw: number): void {
  const at = (s: number, h: number, side = 0): P3 => [x + Math.sin(yaw) * s + Math.cos(yaw) * side, Y + h, z + Math.cos(yaw) * s - Math.sin(yaw) * side];
  prism(into, circle(x, z, .34, 8), Y, Y + .14, STONE, STONE); tube(into, at(0, .1), at(0, 1.22), .09, .06, IRON); tube(into, at(0, 1.2, -.13), at(0, 1.2, .13), .05, .05, IRON);
  for (const side of [-.13, .13]) tube(into, at(0, 1.18, side), at(0, 1.42, side), .025, .025, IRON);
  tube(into, at(-.42, 1.47), at(.2, 1.37), .065, .075, BRASS); tube(into, at(.2, 1.37), at(.72, 1.287), .1, .115, WHITE); tube(into, at(.7, 1.29), at(.78, 1.277), .13, .13, BRASS); tube(into, at(-.5, 1.483), at(-.4, 1.467), .05, .085, IRON);
}

/** Flags streaming from poles, swinging with the wind. */
function flags(scene: Scene, into: Triangles): void {
  const cloth = createFinish(), wave = (t: number) => Math.sin(t * 7) * .16 * t;
  for (let k = 0; k < 10; k++) for (const [low, high, color] of [[0, .28, GOLD], [.28, 1.32, BLUE], [1.32, 1.6, GOLD]] as const) {
    const a = k / 10, b = (k + 1) / 10;
    quad(cloth.plain, [wave(a), low - a * .12, a * 2.7], [wave(b), low - b * .12, b * 2.7], [wave(b), high - b * .12, b * 2.7], [wave(a), high - a * .12, a * 2.7], [1, 0, 0], color);
  }
  const [template] = createFinishMeshes(scene, 'city-flag', cloth);
  template.unfreezeWorldMatrix(); template.isVisible = false;
  const all = FLAGS.map(([x, z], i) => {
    prism(into, circle(x, z, .4, 8), Y, Y + .4, STONE, STONE); tube(into, [x, Y + .3, z], [x, Y + 8.4, z], .09, .05, WHITE); prism(into, circle(x, z, .13, 8), Y + 8.4, Y + 8.62, GOLD, GOLD);
    const flag = template.createInstance(`city-flag-${i}`); flag.position.set(x, Y + 6.7, z); flag.isPickable = false; return flag;
  });
  let time = 0;
  // The breeze comes off the sea, so they point inland.
  scene.onBeforeRenderObservable.add(() => { time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000); all.forEach((flag, i) => { flag.rotation.y = 1.2 + Math.sin(time * .8 + i) * .16 + Math.sin(time * 2.3 + i * 2) * .07; flag.scaling.x = Math.cos(time * 4.2 + i * 1.6) * 1.1; }); });
}

/** What stands only on the north overlook. Its lamps, trees and benches come with the streets' (cityDressing). Needs the city's Havok world. */
export function createOverlook(scene: Scene): Mesh[] {
  const solid = createFinish(), light = createFinish();
  rotunda(solid); spring(solid); windRose(light.plain); flags(scene, solid.plain);
  for (const [x, z, yaw] of TELESCOPES) telescope(solid.plain, x, z, yaw);
  const leaves = flowerBeds(scene, solid.plain), meshes = createFinishMeshes(scene, 'city-overlook', solid);
  for (const mesh of meshes) new PhysicsAggregate(mesh, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene);
  springWater(scene);
  // Over the painted paving, which is itself drawn towards the camera.
  const [floor] = createFinishMeshes(scene, 'city-overlook-floor', light), inlay = floor.material!.clone('city-overlook-inlay')!;
  inlay.zOffset = -4; floor.material = inlay;
  return [...meshes, floor, leaves];
}
