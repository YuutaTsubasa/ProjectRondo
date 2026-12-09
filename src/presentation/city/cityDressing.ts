import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { CITY_DECKS, CITY_LOTS, CITY_TOWERS, SEA_Y, circle, citySurfaceHeight, cityTerrainHeight, type PlanPoint } from '../../domain/city/cityPlan';
import { createNaturalFoliage } from '../babylon/naturalFoliage';
import { applyWind } from '../babylon/wind';
import { MAIN_SHAFT_TOP, createFinish, linear, opening, type CityFinish } from './cityBuildings';
import { createFinishMeshes } from './cityWorld';
import { face, prism, quad, signedArea, triangles, walls, type P3, type Rgb } from './cityGeometry';
import { loadTownModel, type TownModel } from './townModels';
import { BOLLARDS, CAFES, CARGO, FOUNTAIN, OVERLOOK_BENCHES, OVERLOOK_CYPRESSES, OVERLOOK_LAMPS, OVERLOOK_TREES, STREET_LAMPS, STREET_TREES, hillTrees } from './cityPlaces';
import { createOverlook } from './cityOverlook';

const C = Object.fromEntries(Object.entries({ stone: '#d9cfbd', iron: '#39434c', glass: '#ffe9b8', wood: '#7d5f42', plank: '#9a7a56', blue: '#2f5f9e', white: '#ece5d7', gold: '#c39c4e', soil: '#4b3c2c', citrus: '#e59a2f', apple: '#b8402f', leaf: '#5f7d3c', sail: '#f4efe2', hull: '#5b4330', water: '#8fc3d6' }).map(([name, hex]) => [name, linear(hex)])) as Record<'stone' | 'iron' | 'glass' | 'wood' | 'plank' | 'blue' | 'white' | 'gold' | 'soil' | 'citrus' | 'apple' | 'leaf' | 'sail' | 'hull' | 'water', Rgb>;

/** Places in X/Z. Everything stands clear of the walking routes. */
const LAMPS: readonly PlanPoint[] = [[6.5, -50], [-6.5, -50], [4.6, -31], [-7, -31], [3, -8], [-8.2, -12], [-3.2, 27], [-14.2, 28], [1.6, 41], [-24.5, 43], [-2, 66], [-17, 69], ...STREET_LAMPS, ...OVERLOOK_LAMPS];
const CYPRESSES: readonly PlanPoint[] = [[12, -47], [-12, -47], [18, -47], [-18, -47], [26, -47], [-26, -47], [5.8, -24], [-8, -24], [-.5, 31], [-15.5, 33], ...OVERLOOK_CYPRESSES];
const TREES: readonly PlanPoint[] = [[.8, 61], [-17.5, 63.5], [-21, 38.5], [2, 37.5], ...STREET_TREES, ...OVERLOOK_TREES];
const STALLS: readonly (readonly [x: number, z: number, yaw: number, awning: Rgb])[] = [[5.6, -16, -Math.PI / 2, C.blue], [5.2, -11.5, -Math.PI / 2, C.gold], [-10.6, -20, Math.PI / 2, C.blue], [-19.5, 44, 2.2, C.blue], [-17.5, 308, 0, C.gold]];
const BENCHES: readonly (readonly [x: number, z: number, yaw: number])[] = [[-3.2, 64.2, Math.PI], [-25, 55.5, Math.PI / 2], [-14.5, 22.5, Math.PI / 2], ...OVERLOOK_BENCHES];
/** Strings of pennants over South Street: from, to and height. */
const BUNTING: readonly (readonly [PlanPoint, PlanPoint, number])[] = [[[8.2, -29], [-10.4, -29], 6.4], [[7.4, -20], [-11.6, -20], 6.4], [[6.8, -11], [-13, -11], 6.4], [[2.4, 12], [-17, 12], 11.5], [[2, 22], [-16, 22], 11.8]];
const BOATS: readonly (readonly [x: number, z: number, yaw: number, size: number])[] = [[-70, 60, 1.5, 1], [-68, 99, 1.7, .9], [-74, 112, 1.4, 1.1], [-96, 70, .6, 1.4], [-112, 118, 2.4, 1.3], [-185, 40, .9, 1.7], [-230, 150, 2, 1.8], [-170, -90, .3, 1.5],
  // Out past the north overlook, in sight of its sea telescope.
  [-280, 326, 2.6, 1.6], [-330, 309, .4, 1.8], [-362, 336, 1.2, 1.5]];

/** Modelled buildings, street furniture and life for the gate, South Street and Tower Square. Needs the city's Havok world. */
export async function createCityDressing(scene: Scene): Promise<{ casters: AbstractMesh[]; receivers: AbstractMesh[] }> {
  const all = await Promise.all((['house', 'shop', 'tower', 'gate', 'harbour-house', 'townhouse', 'villa', 'palace-wing'] as const).map(kind => loadTownModel(scene, kind)));
  const [house, shop, tower, gate, harbour, townhouse, villa, wing] = all;
  const models: AbstractMesh[] = [], cores = createFinish();
  CITY_LOTS.forEach((lot, i) => {
    if (i < 4) frontLot(models, cores, lot, house, shop);
    else if (i === 4) rowOfHouses(models, cores, lot, harbour, 10);
    else if (i === 5) rowOfHouses(models, cores, lot, townhouse, 11);
    else if (lot.y === 36) surround(models, cores, lot, [wing], 20, 2);
    else if (lot.y === 30) surround(models, cores, lot, [villa], 10);
    else if (lot.y === 12) surround(models, cores, lot, [townhouse, townhouse, villa], 10.5);
    else surround(models, cores, lot, lot.y === 2 ? [harbour] : [townhouse, harbour, townhouse], 11);
  });
  models.push(gate.place(0, 0, -43, 15, Math.PI));
  for (const t of CITY_TOWERS) {
    if (t.id === 'main-tower') models.push(tower.place(t.x, MAIN_SHAFT_TOP, t.z, t.top - MAIN_SHAFT_TOP, Math.PI));
    else if (!t.id.startsWith('gate')) models.push(tower.place(t.x, t.base, t.z, t.top - t.base, Math.PI));
  }

  const finish = createFinish(), out = finish.plain, foliage: Mesh[] = [];
  const ground = (x: number, z: number) => citySurfaceHeight(x, z, 60) ?? 0;
  const body = (x: number, z: number, width: number, height: number, depth: number, yaw = 0) => {
    const mesh = CreateBox('city-prop-body', { width, height, depth }, scene);
    mesh.position.set(x, ground(x, z) + height / 2, z); mesh.rotation.y = yaw; mesh.isVisible = mesh.isPickable = false;
    new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0, friction: .8 }, scene);
  };
  const post = (x: number, z: number, radius: number, from: number, to: number, color: Rgb, sides = 8) => prism(out, circle(x, z, radius, sides), from, to, color, color);
  for (const [x, z] of LAMPS) {
    const y = ground(x, z);
    post(x, z, .28, y, y + .35, C.stone); post(x, z, .07, y, y + 3.5, C.iron); post(x, z, .12, y + 1, y + 1.12, C.gold);
    post(x, z, .2, y + 3.5, y + 4.05, C.glass, 6); post(x, z, .27, y + 3.42, y + 3.5, C.iron, 6); walls(out, circle(x, z, .02, 6), y + 4.45, circle(x, z, .3, 6), y + 4.05, C.iron);
    body(x, z, .4, 3.5, .4);
  }
  const planter = (x: number, z: number, radius: number) => { const y = ground(x, z); post(x, z, radius, y, y + .55, C.stone); post(x, z, radius + .08, y + .5, y + .62, C.white); post(x, z, radius - .12, y + .5, y + .64, C.soil); body(x, z, radius * 1.8, .65, radius * 1.8); return y + .6; };
  CYPRESSES.forEach(([x, z], i) => {
    const y = planter(x, z, .7);
    post(x, z, .1, y, y + 1, C.wood);
    foliage.push(createNaturalFoliage(scene, `city-cypress-${i}`, [{ center: [x, y + 1.7, z], radius: [.62, 1.5, .62], sprays: 150 }, { center: [x, y + 3.3, z], radius: [.4, 1.4, .4], sprays: 90 }], 60 + i));
  });
  TREES.forEach(([x, z], i) => {
    const y = planter(x, z, 1.2);
    post(x, z, .17, y, y + 2.6, C.wood); body(x, z, .4, 3, .4);
    foliage.push(createNaturalFoliage(scene, `city-tree-${i}`, [{ center: [x, y + 3.9, z], radius: [1.9, 1.6, 1.9], sprays: 300 }, { center: [x + .9, y + 3.2, z - .6], radius: [1.2, 1, 1.2], sprays: 120 }], 90 + i));
  });
  for (const mesh of foliage) { (mesh.material as StandardMaterial).diffuseColor.set(.62, .68, .6); mesh.isPickable = false; applyWind(mesh.material!, 12, .06); }

  const crown = createNaturalFoliage(scene, 'city-hill-crown', [{ center: [0, 4.4, 0], radius: [2.1, 2, 2], sprays: 64 }, { center: [1.2, 3.7, .5], radius: [1.4, 1.4, 1.4], sprays: 32 }, { center: [-1.1, 3.9, -.6], radius: [1.4, 1.5, 1.4], sprays: 32 }], 417), wood = createFinish();
  (crown.material as StandardMaterial).diffuseColor.set(.56, .62, .55); applyWind(crown.material!, 12, .06);
  walls(wood.plain, circle(0, 0, .1, 7), 4, circle(0, 0, .3, 7), -.8, C.wood);
  const [trunk] = createFinishMeshes(scene, 'city-hill-trunk', wood), woods: AbstractMesh[] = [];
  trunk.unfreezeWorldMatrix();
  for (const template of [crown, trunk]) template.isVisible = template.isPickable = false;
  hillTrees().forEach(([x, z, size], i) => {
    const y = cityTerrainHeight(x, z);
    for (const template of [crown, trunk]) { const tree = template.createInstance(`${template.name}-${i}`); tree.position.set(x, y, z); tree.rotation.y = i * 2.1; tree.scaling.setAll(size); tree.isPickable = false; tree.freezeWorldMatrix(); woods.push(tree); }
    body(x, z, .6, 4, .6);
  });

  /** A prop's own frame: `u` to its side, `v` out in front. */
  const frame = (x: number, y: number, z: number, yaw: number) => {
    const at = (u: number, h: number, v: number): P3 => [x + Math.cos(yaw) * u + Math.sin(yaw) * v, y + h, z - Math.sin(yaw) * u + Math.cos(yaw) * v];
    return { at, block: (u: number, h: number, v: number, w: number, tall: number, d: number, color: Rgb) => {
      const outline = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): PlanPoint => { const p = at(u + a * w / 2, 0, v + b * d / 2); return [p[0], p[2]]; });
      prism(out, outline, y + h, y + h + tall, color, color);
    } };
  };
  for (const [x, z, yaw, awning] of STALLS) {
    const { at, block } = frame(x, ground(x, z), z, yaw);
    block(0, 0, 0, 2.8, .85, 1.1, C.plank); block(0, .85, 0, 3, .08, 1.3, C.wood);
    for (const u of [-1.4, 1.4]) { block(u, 0, .6, .09, 2.2, .09, C.wood); block(u, 0, -.6, .09, 2.7, .09, C.wood); }
    for (let i = 0; i < 8; i++) {
      const a = -1.6 + i * .4, color = i % 2 ? C.white : awning;
      quad(out, at(a, 2.75, -.75), at(a + .4, 2.75, -.75), at(a + .4, 2.2, .95), at(a, 2.2, .95), [0, 1, 0], color);
      quad(out, at(a, 2.2, .95), at(a + .4, 2.2, .95), at(a + .4, 1.95, .97), at(a, 1.95, .97), [Math.sin(yaw), 0, Math.cos(yaw)], color);
    }
    [C.citrus, C.apple, C.leaf].forEach((fruit, i) => {
      const u = -.95 + i * .95;
      block(u, .93, 0, .8, .14, .95, C.plank);
      for (let k = 0; k < 12; k++) { const p = at(u - .24 + k % 3 * .24, 0, -.33 + Math.floor(k / 3) * .22); walls(out, circle(p[0], p[2], .05, 6), p[1] + 1.25, circle(p[0], p[2], .12, 6), p[1] + 1.1, fruit); }
    });
    body(x, z, 2.9, 1.9, 1.3, yaw);
  }
  for (const [x, z, yaw] of BENCHES) {
    const { block } = frame(x, ground(x, z), z, yaw);
    for (const u of [-.8, .8]) block(u, 0, 0, .18, .42, .5, C.stone);
    block(0, .42, 0, 2.1, .08, .55, C.plank); block(0, .62, -.25, 2.1, .34, .06, C.plank);
    body(x, z, 2.1, .6, .6, yaw);
  }
  CAFES.forEach(([x, z], i) => {
    const y = ground(x, z), cloth = [C.blue, C.gold][i % 2], top = circle(x, z, .05, 8), rim = circle(x, z, 1.45, 8);
    post(x, z, .3, y, y + .06, C.iron); post(x, z, .04, y, y + 2.75, C.wood); post(x, z, .48, y + .7, y + .75, C.white, 12);
    rim.forEach((p, k) => { const q = rim[(k + 1) % 8], color = k % 2 ? C.white : cloth, out3: P3 = [p[0] + q[0] - 2 * x, 1, p[1] + q[1] - 2 * z]; quad(out, [p[0], y + 2.25, p[1]], [q[0], y + 2.25, q[1]], [top[(k + 1) % 8][0], y + 2.7, top[(k + 1) % 8][1]], [top[k][0], y + 2.7, top[k][1]], out3, color); quad(out, [p[0], y + 2.25, p[1]], [q[0], y + 2.25, q[1]], [q[0], y + 2.07, q[1]], [p[0], y + 2.07, p[1]], out3, color); });
    for (let k = 0; k < 3; k++) {
      const a = i * .8 + k * Math.PI * 2 / 3, { block } = frame(x + Math.sin(a) * .95, y, z + Math.cos(a) * .95, a + Math.PI);
      for (const [u, v] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) block(u, 0, v, .04, .44, .04, C.iron);
      block(0, .44, 0, .42, .05, .42, C.plank); block(0, .49, -.19, .42, .42, .04, C.plank);
    }
    body(x, z, 1, .8, 1);
  });
  CARGO.forEach(([x, z], i) => {
    const y = ground(x, z), barrel = (bx: number, bz: number) => { post(bx, bz, .3, y, y + .85, C.wood, 10); for (const h of [.12, .4, .68]) post(bx, bz, .33, y + h, y + h + .07, C.iron, 10); };
    const crate = (u: number, h: number, v: number, size: number, yaw: number) => { const { block } = frame(x + u, y + h, z + v, yaw); block(0, 0, 0, size, size, size, C.plank); for (const e of [0, size - .08]) block(0, e, 0, size + .05, .08, size + .05, C.wood); };
    crate(0, 0, -.6, .9, .1 + i); crate(-.05, 0, .45, .8, .5 * i); crate(0, .9, -.55, .6, .4 + i);
    barrel(x + .05, z + 1.35); barrel(x - .4, z - 1.5);
    body(x, z, 1.1, 1.4, 3.2);
  });
  for (const [x, z] of BOLLARDS) { const y = ground(x, z); post(x, z, .16, y, y + .5, C.iron); post(x, z, .23, y + .5, y + .62, C.iron); body(x, z, .4, .6, .4); }
  // Piles either side of every pier, out over the water.
  for (const { id, half, line: [, , low, end] } of CITY_DECKS) if (id.startsWith('pier')) {
    const length = Math.hypot(end[0] - low[0], end[1] - low[1]), dx = (end[0] - low[0]) / length, dz = (end[1] - low[1]) / length;
    for (let s = .6; s < length; s += (length - 1.2) / 5) for (const side of [-1, 1]) { const x = low[0] + dx * s - dz * side * half, z = low[1] + dz * s + dx * side * half; post(x, z, .2, -8, low[2] + .75, C.wood, 8); post(x, z, .23, low[2] + .62, low[2] + .8, C.iron, 8); }
  }
  createFountain(scene, post, body, ground(...FOUNTAIN));
  for (const [[ax, az], [bx, bz], y] of BUNTING) {
    const count = 26, p = (t: number): P3 => [ax + (bx - ax) * t, y - Math.sin(t * Math.PI) * 1.1, az + (bz - az) * t];
    for (let i = 0; i < count; i++) {
      const a = p((i + .12) / count), b = p((i + .88) / count), tip = p((i + .5) / count), color = [C.blue, C.white, C.gold][i % 3];
      face(out, a, b, [tip[0], tip[1] - .55, tip[2] + Math.sin(i * 2.4) * .1], [0, 0, -1], color);
      const from = p(i / count), to = p((i + 1) / count);
      quad(out, from, to, [to[0], to[1] + .03, to[2]], [from[0], from[1] + .03, from[2]], [0, 0, -1], C.iron);
    }
  }
  // Long pennants on the city wall, either side of the gate.
  for (const x of [13, 20, 27, -13, -20, -27]) for (const [side, z] of [[-1, -44.06], [1, -41.94]] as const) {
    for (const [w, top, low, off, color] of [[.75, 5.4, 2.1, 0, C.gold], [.66, 5.34, 2.25, .02, C.blue], [.12, 4.6, 3, .04, C.gold]] as const) {
      const d = z + side * off;
      quad(out, [x - w, top, d], [x + w, top, d], [x + w, low, d], [x - w, low, d], [0, 0, side], color); face(out, [x - w, low, d], [x + w, low, d], [x, low - w * .8, d], [0, 0, side], color);
    }
  }
  const props = [...createOverlook(scene), ...createFinishMeshes(scene, 'city-props', finish, 100), ...createFinishMeshes(scene, 'city-cores', cores, 100)];
  createBoats(scene); createGulls(scene);
  return { casters: [...models, ...props, ...foliage, ...woods], receivers: [...all.flatMap(model => model.drawn), ...props, crown, trunk] };
}

/** The fountain of the upper square. Its falling water is a ring of uneven threads, turned slowly. */
function createFountain(scene: Scene, post: (x: number, z: number, radius: number, from: number, to: number, color: Rgb, sides?: number) => void, body: (x: number, z: number, width: number, height: number, depth: number, yaw?: number) => void, y: number): void {
  const [x, z] = FOUNTAIN, finish = createFinish();
  post(x, z, 3.3, y, y + .18, C.stone, 24); post(x, z, 2.9, y, y + .62, C.white, 24); post(x, z, 2.55, y, y + .64, C.water, 24);
  post(x, z, .55, y, y + .95, C.stone, 8); post(x, z, .28, y, y + 2.1, C.white, 12); post(x, z, 1.15, y + 1.95, y + 2.15, C.white, 20); post(x, z, 1, y + 1.95, y + 2.17, C.water, 20);
  post(x, z, .16, y, y + 3, C.white, 10); post(x, z, .5, y + 2.9, y + 3.02, C.gold, 16);
  for (const [count, from, to, inner, outer] of [[22, 3.02, 2.17, .5, .72], [44, 2.15, .64, 1.14, 1.5]] as const) for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2, wide = .02 + i * 7 % 5 * .017, at = (t: number, side: number): P3 => { const r = inner + (outer - inner) * Math.sqrt(t), b = a + side * wide / r; return [Math.cos(b) * r, from + (to - from) * t, Math.sin(b) * r]; };
    for (let k = 0; k < 4; k++) quad(finish.plain, at(k / 4, -1), at(k / 4, 1), at((k + 1) / 4, 1), at((k + 1) / 4, -1), [Math.cos(a), .2, Math.sin(a)], C.sail);
  }
  const falls = createFinishMeshes(scene, 'city-fountain', finish);
  const spray = new StandardMaterial('city-fountain-water', scene);
  spray.diffuseColor.set(.75, .9, .96); spray.emissiveColor.set(.2, .27, .3); spray.alpha = .42; spray.backFaceCulling = false;
  for (const mesh of falls) { mesh.unfreezeWorldMatrix(); mesh.position.set(x, y, z); mesh.material = spray; }
  scene.onBeforeRenderObservable.add(() => { for (const mesh of falls) mesh.rotation.y += Math.min(.05, scene.getEngine().getDeltaTime() / 1000) * .9; });
  body(x, z, 5.4, 1.2, 2.4); body(x, z, 2.4, 1.2, 5.4); body(x, z, 5.4, 1.2, 2.4, Math.PI / 4); body(x, z, 5.4, 1.2, 2.4, -Math.PI / 4);
}

interface Placed { readonly model: TownModel; readonly house: AbstractMesh; readonly neighbours: [boolean, boolean] }
/** Whether a house's plot, widened by `margin`, holds a point. */
const covers = ({ model, house: { position, rotation, scaling } }: Placed, x: number, z: number, margin: number): boolean => {
  const dx = x - position.x, dz = z - position.z, sin = Math.sin(rotation.y), cos = Math.cos(rotation.y);
  return Math.abs(dx * cos - dz * sin) < model.width * scaling.x / 2 + margin && Math.abs(dx * sin + dz * cos) < model.depth * scaling.z / 2 + margin;
};
const CORE_STONE = linear('#ddd3c2'), END_GLASS = linear('#4d6478');
/**
 * How far a model's masonry core reaches: to its front in half depths, and up in heights; then where the model's own foot ends, in half widths and half depths.
 * Open arcades stay clear. The townhouse's reaches to just behind its door, over the slits in its front.
 */
const CORES: Record<string, readonly [front: number, top: number, footSide: number, footFront: number]> = { house: [.6, .66, .97, .95], shop: [.6, .66, 1, .98], townhouse: [.76, .72, .9, .94], 'harbour-house': [.42, .7, .97, .67], villa: [.4, .7, .97, .98], 'palace-wing': [.4, .6, .97, .96] };
/**
 * Stone inside a house. The models' side walls stand back from their eaves, so a row of them would have slits between the houses:
 * on a side with a neighbour the core fills the whole plot. The townhouse's own side wall is broken, so its core covers that too, with windows.
 */
function core(into: CityFinish, model: TownModel, house: AbstractMesh, neighbours: readonly [left: boolean, right: boolean], around: readonly Placed[] = []): void {
  const kind = model.mesh.name.replace('town-model-', ''), [front, top, footSide, footFront] = CORES[kind], { x, y, z } = house.position, yaw = house.rotation.y, tall = house.scaling.y;
  const w = model.width * house.scaling.x / 2, d = model.depth * house.scaling.z / 2, broken = kind === 'townhouse';
  const at = (u: number, v: number): PlanPoint => [x + Math.cos(yaw) * u + Math.sin(yaw) * v, z - Math.sin(yaw) * u + Math.cos(yaw) * v];
  const [l, r] = neighbours.map(next => w * (next ? 1 : broken ? .98 : .8));
  prism(into.wall, [at(-l, -d * .86), at(r, -d * .86), at(r, d * front), at(-l, d * front)], y - .5, y + tall * top, CORE_STONE, CORE_STONE);
  // The models have no underside, and some stand out over a terrace wall.
  prism(into.wall, [at(-w * footSide, -d * .86), at(w * footSide, -d * .86), at(w * footSide, d * footFront), at(-w * footSide, d * footFront)], y - .6, y - .01, CORE_STONE, CORE_STONE);
  if (broken) ([[-1, l, neighbours[0]], [1, r, neighbours[1]]] as const).forEach(([side, reach, next]) => {
    const [px, pz] = at(side * reach, d * .12);
    if (!next && !around.some(other => other.house !== house && covers(other, px, pz, .7))) for (const floor of [.13, .44]) { opening(into, px, y + tall * floor, pz, [Math.cos(yaw) * side, -Math.sin(yaw) * side], .85, 1.75, END_GLASS); }
  });
}

/** Rows of houses with their fronts on the lot's edge, where its collision stands. */
function frontLot(into: AbstractMesh[], cores: CityFinish, lot: Lot, house: TownModel, shop: TownModel): void {
  const { outline } = lot, turn = Math.sign(signedArea(outline)), height = lot.height < 8 ? 6.8 : 8.6;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length, nx = dz * turn, nz = -dx * turn;
    // Two sides run corner to corner and the others fit between them.
    const inset = i % 2 ? 0 : house.depth * height * .86, room = length - inset * 2, count = Math.max(1, Math.round(room / (house.width * height))), each = room / count;
    for (let k = 0; k < count; k++) {
      const model = (i + k) % 3 === 1 ? shop : house, s = inset + (k + .5) * each, back = model.depth * height / 2 - .3;
      const placed = model.place(ax + dx * s - nx * back, lot.y, az + dz * s - nz * back, height, Math.atan2(nx, nz), each / (model.width * height));
      into.push(placed); core(cores, model, placed, beside(k, count, turn));
    }
  });
}

/** Which sides of house `k` of a row have a neighbour, seen from the model. */
const beside = (k: number, count: number, turn: number): [boolean, boolean] => turn > 0 ? [k < count - 1, k > 0] : [k > 0, k < count - 1];
type Lot = (typeof CITY_LOTS)[number];
/** Two shallow rows back to back on a narrow lot, so that both of its streets have fronts. */
function rowOfHouses(into: AbstractMesh[], cores: CityFinish, { outline, y }: Lot, model: TownModel, height: number): void {
  const turn = Math.sign(signedArea(outline)), across = Math.hypot(outline[0][0] - outline[1][0], outline[0][1] - outline[1][1]), depth = across * .6 / (model.depth * height);
  for (const i of [1, 3]) {
    const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % 4], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length, nx = dz * turn, nz = -dx * turn, count = Math.round(length / (model.width * height)), back = across * .3 - .3;
    for (let k = 0; k < count; k++) {
      const t = (k + .5) / count, tall = height * (.96 + k * 5 % 4 * .025), placed = model.place(ax + (bx - ax) * t - nx * back, y, az + (bz - az) * t - nz * back, tall, Math.atan2(nx, nz), length / count / (model.width * tall), depth);
      into.push(placed); core(cores, model, placed, beside(k, count, turn));
    }
  }
}
/**
 * Houses along every long side of a lot, run into each other at its corners. `inset` keeps a corner house's side wall behind its neighbour's windows;
 * at a sharp corner that takes more room, as the neighbour's front cuts across behind it.
 */
function surround(into: AbstractMesh[], cores: CityFinish, { outline, y }: Lot, models: readonly TownModel[], height: number, inset = height * .18): void {
  const turn = Math.sign(signedArea(outline)), row: Placed[] = [];
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length, nx = dz * turn, nz = -dx * turn;
    const sharp = (other: PlanPoint, [x, z]: PlanPoint, way: 1 | -1) => {
      const ox = other[0] - x, oz = other[1] - z, along = (ox * dx + oz * dz) * way, across = Math.abs(ox * dz - oz * dx);
      return Math.max(inset, (models[0].depth * height - .5) * along / across + .8);
    };
    const fit = (ends: readonly [number, number]) => ({ start: ends[0], room: length - ends[0] - ends[1], count: Math.round((length - ends[0] - ends[1]) / (models[0].width * height)) });
    const n = outline.length, wanted = fit([sharp(outline[(i + n - 1) % n], outline[i], 1), sharp(outline[(i + 2) % n], outline[(i + 1) % n], -1)]), { start, room, count } = wanted.count < 1 ? fit([inset, inset]) : wanted;
    if (count < 1) return;
    for (let k = 0; k < count; k++) {
      const corner = k === 0 || k === count - 1, model = models[corner ? 0 : (i + k) % models.length], tall = height * (models.length > 1 && !corner ? .94 + (i + k * 3) % 4 * .03 : 1), s = start + (k + .5) * room / count, back = model.depth * tall / 2 - .3;
      const placed = model.place(ax + dx * s - nx * back, y, az + dz * s - nz * back, tall, Math.atan2(nx, nz), room / count / (model.width * tall));
      into.push(placed); row.push({ model, house: placed, neighbours: beside(k, count, turn) });
    }
  });
  for (const { model, house, neighbours } of row) core(cores, model, house, neighbours, row);
}

/** Sailing boats rocking at the piers and out at sea. */
function createBoats(scene: Scene): void {
  const finish = createFinish(), into = finish.plain;
  const hull = (y: number, w: number, l: number): PlanPoint[] => [[0, l], [w * .7, l * .5], [w, -l * .2], [w * .75, -l], [-w * .75, -l], [-w, -l * .2], [-w * .7, l * .5]];
  walls(into, hull(1, 1.35, 4), 1, hull(0, .7, 3.1), -.5, C.hull); walls(into, hull(1, 1.42, 4.1), 1.12, hull(1, 1.4, 4.05), .92, C.white);
  for (const [a, b, c] of [[0, 1, 2], [0, 2, 5], [0, 5, 6], [2, 3, 4], [2, 4, 5]]) { const o = hull(1, 1.3, 3.9); face(into, [o[a][0], .85, o[a][1]], [o[b][0], .85, o[b][1]], [o[c][0], .85, o[c][1]], [0, 1, 0], C.plank); }
  prism(into, circle(0, .4, .09, 6), .8, 8.6, C.wood, C.wood);
  for (const side of [-1, 1]) { face(into, [side * .02, 8.2, .3], [side * .02, 1.9, .3], [side * .6, 1.9, -3.5], [side, 0, 0], C.sail); face(into, [side * .02, 7.6, .55], [side * .02, 1.6, .7], [side * .25, 1.5, 3.9], [side, 0, 0], C.sail); }
  face(into, [0, 8.6, .4], [0, 8.2, .4], [0, 8.4, -.6], [1, 0, 0], C.blue);
  const [template] = createFinishMeshes(scene, 'city-boat', finish);
  template.unfreezeWorldMatrix(); template.isVisible = false;
  const boats = BOATS.map(([x, z, yaw, size], i) => { const boat = template.createInstance(`city-boat-${i}`); boat.position.set(x, SEA_Y, z); boat.rotation.y = yaw; boat.scaling.setAll(size); boat.isPickable = false; return boat; });
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    boats.forEach((boat, i) => { boat.position.y = SEA_Y + .1 + Math.sin(time * .9 + i * 2) * .12; boat.rotation.x = Math.sin(time * .7 + i) * .025; boat.rotation.z = Math.sin(time * .8 + i * 1.7) * .05; });
  });
}

/** Gulls circling the gate, the square, the harbour and the overlook. A wingbeat is the V of the wings turning over. */
function createGulls(scene: Scene): void {
  const finish = createFinish(), into = finish.plain, grey = linear('#c9d2d8'), tip = linear('#3c444b');
  for (const side of [-1, 1]) { quad(into, [0, 0, .16], [0, 0, -.16], [side * .5, .16, -.14], [side * .5, .16, .14], [0, 1, 0], grey); face(into, [side * .5, .16, .14], [side * .5, .16, -.14], [side * 1, .1, -.16], [0, 1, 0], tip); }
  quad(into, [0, .02, .42], [.09, 0, 0], [0, .02, -.45], [-.09, 0, 0], [0, 1, 0], C.white);
  const [template] = createFinishMeshes(scene, 'city-gull', finish);
  template.unfreezeWorldMatrix(); template.isVisible = false;
  const flocks = [[-20, -30, 22, 15], [-16, 45, 30, 20], [-75, 80, 12, 28], [-52, 316, 56, 22]] as const;
  const gulls = Array.from({ length: 20 }, (_, i) => { const gull = template.createInstance(`city-gull-${i}`); gull.isPickable = false; return { gull, flock: flocks[i % 4], i }; });
  let time = 0;
  scene.onBeforeRenderObservable.add(() => {
    time += Math.min(.05, scene.getEngine().getDeltaTime() / 1000);
    for (const { gull, flock: [x, z, y, radius], i } of gulls) {
      const r = radius + i % 5 * 2.6, way = i % 2 ? 1 : -1, a = i * 1.9 + way * time * 7 / r, glide = Math.sin(time * .5 + i * 2.3) > .1;
      gull.position.set(x + Math.cos(a) * r, y + i % 4 * 1.7 + Math.sin(time * .6 + i) * .8, z + Math.sin(a) * r);
      // Facing along the circle, banked into it.
      gull.rotation.set(0, Math.atan2(-Math.sin(a) * way, Math.cos(a) * way), way * .3); gull.scaling.y = glide ? 1 : .3 + Math.sin(time * 9 + i) * 1.5;
    }
  });
}
