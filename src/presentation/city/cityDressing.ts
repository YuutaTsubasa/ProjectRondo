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
import { loadTownModel, loadUnitModel, type TownModel } from './townModels';
import { BOLLARDS, CAFES, CARGO, FOUNTAIN, OVERLOOK_BENCHES, OVERLOOK_CYPRESSES, OVERLOOK_LAMPS, OVERLOOK_TREES, STREET_LAMPS, STREET_TREES, hillTrees } from './cityPlaces';
import { createOverlook } from './cityOverlook';
import { createWallBanners } from './cityBanners';
import { createBunting } from './cityBunting';
import { FLAGPOLE_REACH, createFlagpole } from './cityFlagpole';
import { createBollards } from './cityBollard';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Obstacle } from '../../domain/city/cityWalks';
import type { Home, Spot } from '../../domain/city/townsfolk';
import { createBoats, createGulls, type Boat, type Flock } from './seaLife';

const C = Object.fromEntries(Object.entries({ stone: '#d9cfbd', iron: '#39434c', glass: '#ffe9b8', wood: '#7d5f42', plank: '#9a7a56', blue: '#2f5f9e', white: '#ece5d7', gold: '#c39c4e', soil: '#4b3c2c', wet: '#3a3328', weed: '#4f5a3a', rope: '#b59d72', citrus: '#e59a2f', apple: '#b8402f', leaf: '#5f7d3c', sail: '#f4efe2', hull: '#5b4330', water: '#8fc3d6' }).map(([name, hex]) => [name, linear(hex)])) as Record<'stone' | 'iron' | 'glass' | 'wood' | 'plank' | 'blue' | 'white' | 'gold' | 'soil' | 'wet' | 'weed' | 'rope' | 'citrus' | 'apple' | 'leaf' | 'sail' | 'hull' | 'water', Rgb>;

/** Places in X/Z. Everything stands clear of the walking routes. */
const LAMPS: readonly PlanPoint[] = [[6.5, -50], [-6.5, -50], [4.6, -31], [-7, -31], [3, -8], [-8.2, -12], [-3.2, 27], [-14.2, 28], [1.6, 41], [-24.5, 43], [-2, 66], [-17, 69], ...STREET_LAMPS, ...OVERLOOK_LAMPS];
const CYPRESSES: readonly PlanPoint[] = [[12, -47], [-12, -47], [18, -47], [-18, -47], [26, -47], [-26, -47], [5.8, -24], [-8, -24], [-.5, 31], [-15.5, 33], ...OVERLOOK_CYPRESSES];
const TREES: readonly PlanPoint[] = [[.8, 61], [-17.5, 63.5], [-21, 38.5], [2, 37.5], ...STREET_TREES, ...OVERLOOK_TREES];
const STALLS: readonly (readonly [x: number, z: number, yaw: number, awning: Rgb])[] = [[5.6, -16, -Math.PI / 2, C.blue], [5.2, -11.5, -Math.PI / 2, C.gold], [-10.6, -20, Math.PI / 2, C.blue], [-19.5, 44, 2.2, C.blue], [-17.5, 308, 0, C.gold]];
const BENCHES: readonly (readonly [x: number, z: number, yaw: number])[] = [[-3.2, 64.2, Math.PI], [-25, 55.5, Math.PI / 2], [-14.5, 22.5, Math.PI / 2], ...OVERLOOK_BENCHES];
/** Strings of pennants over South Street: from, to and height. */
/**
 * Pennant strings: each end and the height it is tied at. Every end is on a house front (measured against the models)
 * or on a flagpole of BUNTING_POLES. Over Tower Square the first string runs down to the house below the square's west
 * edge, under its eaves; the second ends on a pole in the open square.
 */
const BUNTING: readonly (readonly [PlanPoint, number, PlanPoint, number])[] = [
  [[9.3, -29], 6.4, [-10, -29], 6.4], [[8.02, -20], 6.4, [-11.27, -20], 6.4], [[7.28, -11], 6.4, [-13.01, -11], 6.4],
  [[5.06, 12], 11.5, [-16.77, 12], 8], [[2.69, 22], 11.8, [-16, 22], 11.8]];
/** Iron flagpoles that carry a pennant string's end where no wall is: the end's x and z, its height, and the way to the string. */
const BUNTING_POLES: readonly (readonly [number, number, number, readonly [number, number]])[] = [[-16, 22, 11.8, [1, 0]]];
/** Where each pole stands: back from the string's end by its arm's reach. */
const POLE_AT = BUNTING_POLES.map(([x, z, , [dx, dz]]) => [x - dx * FLAGPOLE_REACH, z - dz * FLAGPOLE_REACH] as const);
const BOATS: readonly Boat[] = [[-70, 60, 1.5, 1], [-68, 99, 1.7, .9], [-74, 112, 1.4, 1.1], [-96, 70, .6, 1.4], [-112, 118, 2.4, 1.3], [-185, 40, .9, 1.7], [-230, 150, 2, 1.8], [-170, -90, .3, 1.5],
  // Out past the north overlook, in sight of its sea telescope.
  [-280, 326, 2.6, 1.6], [-330, 309, .4, 1.8], [-362, 336, 1.2, 1.5]];
/** Gulls circle the gate, the square, the harbour and the overlook. */
const GULLS: readonly Flock[] = [[-20, -30, 22, 15], [-16, 45, 30, 20], [-75, 80, 12, 28], [-52, 316, 56, 22]];

/** Modelled buildings, street furniture and life for the gate, South Street and Tower Square. Needs the city's Havok world. */
/** Furniture the townsfolk walk round: x, z and radius. */
export function cityObstacles(): Obstacle[] {
  return [...LAMPS.map(([x, z]): Obstacle => [x, z, .4]), ...CYPRESSES.map(([x, z]): Obstacle => [x, z, .7]), ...TREES.map(([x, z]): Obstacle => [x, z, 1.1]),
    ...STALLS.map(([x, z]): Obstacle => [x, z, 1.7]), ...BENCHES.map(([x, z]): Obstacle => [x, z, 1.1]), ...CAFES.map(([x, z]): Obstacle => [x, z, 1.5]),
    [...FOUNTAIN, 3.5], ...CARGO.map(([x, z]): Obstacle => [x, z, 1.4]), ...BOLLARDS.map(([x, z]): Obstacle => [x, z, .3]),
    ...POLE_AT.map(([x, z]): Obstacle => [x, z, .45])];
}
/** Where the townsfolk stop: two places in front of each stall, both ends of each bench, every café chair. */
export function citySpots(): Spot[] {
  const at = (x: number, z: number, yaw: number, u: number, v: number): PlanPoint => [x + Math.cos(yaw) * u + Math.sin(yaw) * v, z - Math.sin(yaw) * u + Math.cos(yaw) * v];
  const spots: Spot[] = [];
  for (const [x, z, yaw] of STALLS) for (const u of [-.8, .8]) { const [px, pz] = at(x, z, yaw, u, 1.45); spots.push({ kind: 'stall', approach: at(x, z, yaw, u * 1.4, 2.6), x: px, z: pz, lift: 0, yaw: yaw + Math.PI }); }
  for (const [x, z, yaw] of BENCHES) for (const u of [-.5, .5]) { const [px, pz] = at(x, z, yaw, u, .02); spots.push({ kind: 'seat', approach: at(x, z, yaw, u, 1.7), x: px, z: pz, lift: 0, yaw }); }
  CAFES.forEach(([x, z], i) => { for (let k = 0; k < 3; k++) {
    const a = i * .8 + k * Math.PI * 2 / 3, cx = x + Math.sin(a) * .95, cz = z + Math.cos(a) * .95;
    spots.push({ kind: 'seat', approach: [x + Math.sin(a) * 2.1, z + Math.cos(a) * 2.1], x: cx, z: cz, lift: .03, yaw: a + Math.PI });
  } });
  return spots;
}

export async function createCityDressing(scene: Scene): Promise<{ casters: AbstractMesh[]; receivers: AbstractMesh[]; homes: Home[] }> {
  const all = await Promise.all((['house', 'shop', 'tower', 'gate', 'harbour-house', 'townhouse', 'villa', 'palace-wing'] as const).map(kind => loadTownModel(scene, kind)));
  const [house, shop, tower, gate, harbour, townhouse, villa, wing] = all;
  // The streets' Tripo props, packed with the continent's (public/continent/README.md).
  const [lamp, planterModel, stallBlue, stallGold, tableModel, chairModel, benchModel, crateModel, barrelModel] = await Promise.all((['street-lamp', 'stone-planter', 'market-stall-blue', 'market-stall-gold', 'cafe-table', 'cafe-chair', 'park-bench', 'cargo-crate', 'cargo-barrel'] as const).map(kind => loadUnitModel(scene, `/continent/${kind}.glb`, kind)));
  const models: AbstractMesh[] = [], cores = createFinish(), homes: Home[] = [];
  CITY_LOTS.forEach((lot, i) => {
    const before = models.length;
    if (i < 4) frontLot(models, cores, lot, house, shop);
    else if (i === 4) rowOfHouses(models, cores, lot, harbour, 10);
    else if (i === 5 || i === 7 || i === 9) rowOfHouses(models, cores, lot, townhouse, 11);
    else if (lot.y === 36) surround(models, cores, lot, [wing], 20, 2);
    else if (lot.y === 30) surround(models, cores, lot, [villa], 10);
    else if (lot.y === 12) surround(models, cores, lot, [townhouse, townhouse, villa], 10.5);
    else surround(models, cores, lot, lot.y === 2 ? [harbour] : [townhouse, harbour, townhouse], 11);
    // Nobody lives in the palace. A door is just in front of the middle of a house's front.
    if (lot.y !== 36) for (const house of models.slice(before) as InstancedMesh[]) {
      const model = all.find(m => m.mesh === house.sourceMesh)!, reach = model.depth * house.scaling.z / 2 + .9;
      homes.push({ x: house.position.x + Math.sin(house.rotation.y) * reach, z: house.position.z + Math.cos(house.rotation.y) * reach, yaw: house.rotation.y, y: house.position.y });
    }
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
  const props: AbstractMesh[] = [];
  // A lamp is the Tripo model 4.4 m tall; its lantern is turned a little differently on each.
  LAMPS.forEach(([x, z], i) => { props.push(lamp.place(x, ground(x, z), z, 4.4, i * 1.3)); body(x, z, .4, 3.5, .4); });
  /**
   * A stone planter `width` across and `tall` high. The Tripo model is a little wider than tall, so it is stretched
   * across rather than drawn chest-high. Returns the height of its soil, about nine tenths up.
   */
  const planter = (x: number, z: number, width: number, tall: number, yaw: number) => {
    const y = ground(x, z), across = width / (tall * planterModel.width);
    props.push(planterModel.place(x, y, z, tall, yaw, across, across)); body(x, z, width * .9, tall, width * .9, yaw);
    return y + tall * .88;
  };
  CYPRESSES.forEach(([x, z], i) => {
    const y = planter(x, z, 1.5, .85, i * .4);
    post(x, z, .1, y, y + 1, C.wood);
    foliage.push(createNaturalFoliage(scene, `city-cypress-${i}`, [{ center: [x, y + 1.7, z], radius: [.62, 1.5, .62], sprays: 150 }, { center: [x, y + 3.3, z], radius: [.4, 1.4, .4], sprays: 90 }], 60 + i));
  });
  TREES.forEach(([x, z], i) => {
    const y = planter(x, z, 2.4, 1.05, i * .4);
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
  // A stall is a Tripo model 2.9 m tall: blue awnings sell fruit, gold ones bread and flowers. Its counter faces `yaw`.
  for (const [x, z, yaw, awning] of STALLS) {
    props.push((awning === C.blue ? stallBlue : stallGold).place(x, ground(x, z), z, 2.9, yaw));
    body(x, z, 2.9, 1.9, 1.3, yaw);
  }
  // A bench is the Tripo model a metre tall (1.6 m long): white stone ends, wooden slats, iron brackets.
  for (const [x, z, yaw] of BENCHES) {
    props.push(benchModel.place(x, ground(x, z), z, 1, yaw));
    body(x, z, 1.6, .6, .6, yaw);
  }
  // A café is a marble-topped Tripo table .75 m tall under a striped parasol, with three Tripo bistro chairs facing it.
  CAFES.forEach(([x, z], i) => {
    const y = ground(x, z);
    props.push(tableModel.place(x, y, z, .75, i * .7));
    parasol(out, x, y, z, [C.blue, C.gold][i % 2], i * .3);
    for (let k = 0; k < 3; k++) {
      const a = i * .8 + k * Math.PI * 2 / 3;
      props.push(chairModel.place(x + Math.sin(a) * .95, y, z + Math.cos(a) * .95, .92, a + Math.PI));
    }
    body(x, z, 1, .8, 1);
  });
  // Cargo on the quay: Tripo crates (two on the ground, a small one on top) and barrels at either end, each turned a little differently.
  CARGO.forEach(([x, z], i) => {
    const y = ground(x, z), crate = (u: number, h: number, v: number, size: number, yaw: number) => props.push(crateModel.place(x + u, y + h, z + v, size, yaw));
    crate(0, 0, -.6, .9, .1 + i); crate(-.05, 0, .45, .8, .5 * i); crate(0, .9, -.55, .6, .4 + i);
    for (const [bx, bz, turn] of [[x + .05, z + 1.35, i], [x - .4, z - 1.5, i * 2.3]] as const) props.push(barrelModel.place(bx, y, bz, .9, turn));
    body(x, z, 1.1, 1.4, 3.2);
  });
  const bollards = createBollards(scene, BOLLARDS, ground);
  for (const [x, z] of BOLLARDS) body(x, z, .4, .6, .4);
  // Piles either side of every pier, out over the water.
  for (const { id, half, line: [, , low, end] } of CITY_DECKS) if (id.startsWith('pier')) {
    const length = Math.hypot(end[0] - low[0], end[1] - low[1]), dx = (end[0] - low[0]) / length, dz = (end[1] - low[1]) / length;
    for (let s = .6; s < length; s += (length - 1.2) / 5) for (const side of [-1, 1]) {
      // A pile: dark and weedy where the tide wets it, a rope lashing under the deck, and a rounded, weathered head.
      const x = low[0] + dx * s - dz * side * half, z = low[1] + dz * s + dx * side * half, top = low[2] + .95;
      post(x, z, .2, -8, SEA_Y + .1, C.wet, 12); post(x, z, .205, SEA_Y + .1, SEA_Y + .45, C.weed, 12); post(x, z, .2, SEA_Y + .45, top - .08, C.wood, 12);
      post(x, z, .215, low[2] - .5, low[2] - .38, C.rope, 12); post(x, z, .215, low[2] - .3, low[2] - .18, C.rope, 12);
      post(x, z, .17, top - .08, top, C.plank, 12);
    }
  }
  createFountain(scene, post, body, ground(...FOUNTAIN));
  const bunting = createBunting(scene, out, BUNTING.map(([from, y, to, toY]) => ({ from, y, to, toY, sag: .9 })), C.iron, C.gold);
  const poles = BUNTING_POLES.flatMap(([, , tie, toward], i) => {
    const [x, z] = POLE_AT[i];
    body(x, z, .5, 3, .5);
    return createFlagpole(scene, { x, z, ground: ground(x, z), tie, toward });
  });
  // Long banners on the city wall, either side of the gate. Outside they hang between the cypresses (x ±12, ±18, ±26).
  const banners = createWallBanners(scene, out, [
    ...[15, 22, -15, -22].map(x => ({ x, z: -44.06, top: 5.45, facing: -1 }) as const),
    ...[13, 20, 27, -13, -20, -27].map(x => ({ x, z: -41.94, top: 5.45, facing: 1 }) as const),
  ], C.iron, C.gold);
  const meshes = [...createOverlook(scene), ...createFinishMeshes(scene, 'city-props', finish, 100), ...createFinishMeshes(scene, 'city-cores', cores, 100)];
  createBoats(scene, BOATS, SEA_Y); createGulls(scene, GULLS);
  return { homes, casters: [...models, ...props, ...meshes, ...foliage, ...woods, bunting, ...poles, ...bollards], receivers: [...[...all, lamp, planterModel, stallBlue, stallGold, tableModel, chairModel, benchModel, crateModel, barrelModel].flatMap(model => model.drawn), ...meshes, crown, trunk, banners, bunting] };
}

/**
 * A café parasol over a table at (x, y, z): a wooden pole with a gold ring through the table, sixteen panels of `cloth` and
 * cream that bow out from the crown to the rim, a scalloped valance, slim ribs underneath and a gold finial.
 */
function parasol(into: ReturnType<typeof triangles>, x: number, y: number, z: number, cloth: Rgb, turn: number): void {
  const n = 16, ring = (radius: number, h: number, k: number): P3 => { const a = turn + k * Math.PI * 2 / n; return [x + Math.sin(a) * radius, y + h, z + Math.cos(a) * radius]; };
  const round = (radius: number, from: number, to: number, color: Rgb, sides = 10) => prism(into, circle(x, z, radius, sides), y + from, y + to, color, color);
  round(.028, .7, 2.78, C.wood); round(.04, 1.55, 1.6, C.gold); round(.045, 2.05, 2.12, C.iron);
  // Crown, shoulder and rim: the canopy bows out a little between them.
  const rows: readonly (readonly [number, number])[] = [[.07, 2.72], [.78, 2.55], [1.48, 2.24]];
  for (let k = 0; k < n; k++) {
    const color = k % 2 ? C.white : cloth;
    for (let r = 0; r < rows.length - 1; r++) {
      const [ri, hi] = rows[r], [ro, ho] = rows[r + 1], a = ring(ri, hi, k), b = ring(ri, hi, k + 1), c = ring(ro, ho, k + 1), d = ring(ro, ho, k);
      const mid = ring((ri + ro) / 2, 0, k + .5), up: P3 = [mid[0] - x, 1.6, mid[2] - z];
      // One-sided like the rest of the props, so the underside is lit as the top is and never goes black in shade.
      quad(into, a, b, c, d, up, color);
    }
    // The valance hangs from the rim and comes to a point in the middle of each panel.
    const p = ring(1.48, 2.24, k), q = ring(1.48, 2.24, k + 1), pl = ring(1.48, 2.1, k), ql = ring(1.48, 2.1, k + 1), tip = ring(1.48, 2.02, k + .5);
    const outward = ring(1, 0, k + .5), side: P3 = [outward[0] - x, 0, outward[2] - z];
    quad(into, p, q, ql, pl, side, color); face(into, pl, ql, tip, side, color);
    // A rib from the runner on the pole out to just inside the rim.
    const rib = ring(1.4, 2.25, k), rib2 = ring(1.4, 2.22, k), foot = ring(.05, 2.1, k), foot2 = ring(.05, 2.06, k);
    quad(into, foot, rib, rib2, foot2, [0, -1, 0], C.wood);
  }
  // The finial: a gold knob on the crown.
  round(.07, 2.72, 2.76, C.gold, 10); round(.045, 2.76, 2.86, C.gold, 8); round(.02, 2.86, 2.92, C.gold, 6);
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
