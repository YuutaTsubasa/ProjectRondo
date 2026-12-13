import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { TOWNS, nearestRoad, townGround, type Town, type TownId } from '../../domain/continent/continent';
import { OASIS_PALACE, townLots } from '../../domain/continent/towns';
import { loadUnitModel, type TownModel } from '../city/townModels';
import { MINIGAME_SPOTS, spotPoint } from '../../domain/minigames/minigame';

/** The continent's Tripo models, packed by tools/continent/import-glb.py into public/continent. */
export const CONTINENT_MODELS = ['mushroom-house', 'great-tree', 'timber-house', 'bathhouse', 'snow-house', 'ice-tower', 'adobe-house', 'oasis-palace', 'palm', 'post-office', 'snow-pine', 'glow-mushrooms'] as const;
export type ContinentModel = typeof CONTINENT_MODELS[number];
const HOUSES: Record<TownId, ContinentModel> = { 'fairy-village': 'mushroom-house', 'hot-spring': 'timber-house', oasis: 'adobe-house', 'ice-town': 'snow-house' };
/** What grows round each town, if anything, and how tall. */
const GROWTH: Partial<Record<TownId, readonly [ContinentModel, number]>> = { 'fairy-village': ['glow-mushrooms', 3.2], oasis: ['palm', 9], 'ice-town': ['snow-pine', 10] };
/** Where the hot spring town's bathhouse stands, from the middle of its square, and how wide. */
const BATHHOUSE = { dz: 6, width: 15 } as const;
const HOT_POOLS = [[-6, -4, 4], [5.5, -5, 3.4], [0, -10.5, 2.8]] as const;

/** A height at which a model fills a footprint without spilling over it. */
const fit = (model: TownModel, width: number, depth: number) => Math.min(width / model.width, depth / model.depth);
/** A fixed scatter: the same trees in the same places every time. */
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * The four towns. Every building has an invisible solid where the walk grid says it stands, and a greybox
 * stand-in until the Tripo models arrive; then the models take its place. Pools and ponds stay as they are.
 */
export function createContinentTowns(scene: Scene): { readonly meshes: readonly Mesh[]; readonly ready: Promise<void> } {
  const materials = new Map<string, StandardMaterial>();
  const paint = (hex: string, glow = 0) => {
    const key = hex + glow;
    let m = materials.get(key);
    if (!m) {
      m = new StandardMaterial(`town-${key}`, scene); const c = Color3.FromHexString(hex);
      m.diffuseColor = c.scale(.7); m.ambientColor = m.diffuseColor; m.specularColor = Color3.Black(); m.emissiveColor = c.scale(glow); materials.set(key, m);
    }
    return m;
  };
  const meshes: Mesh[] = [], standIns = new Map<TownId, Mesh>();
  const merge = (parts: Mesh[], name: string) => {
    const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true);
    if (merged) { merged.name = name; merged.isPickable = false; merged.freezeWorldMatrix(); meshes.push(merged); }
    return merged;
  };
  for (const town of TOWNS) {
    const standIn: Mesh[] = [], kept: Mesh[] = [], y = townGround(town);
    const add = (into: Mesh[], mesh: Mesh, hex: string, glow = 0) => { mesh.material = paint(hex, glow); into.push(mesh); return mesh; };
    /** An invisible solid the knight cannot walk through. */
    const solid = (mesh: Mesh, shape: PhysicsShapeType) => { mesh.isVisible = false; mesh.isPickable = false; new PhysicsAggregate(mesh, shape, { mass: 0 }, scene); };
    for (const lot of townLots(town)) {
      const post = lot.kind === 'post', wall = post ? 5 : 4.5;
      const body = CreateBox('house-solid', { width: lot.width, height: wall, depth: lot.depth }, scene);
      body.position.set(lot.x, y + wall / 2, lot.z); body.rotation.y = lot.yaw; solid(body, PhysicsShapeType.BOX);
      const shell = CreateBox('house', { width: lot.width, height: wall, depth: lot.depth }, scene);
      shell.position.copyFrom(body.position); shell.rotation.y = lot.yaw; add(standIn, shell, post ? '#f2ece0' : '#c9b8a0');
      const roof = CreateBox('roof', { width: lot.width / Math.SQRT2 + .3, height: lot.width / Math.SQRT2 + .3, depth: lot.depth + .6 }, scene);
      roof.position.set(lot.x, y + wall, lot.z); roof.rotation.set(0, lot.yaw, Math.PI / 4); add(standIn, roof, post ? '#c0392b' : '#6b7d8f');
    }
    landmark(town);
    // Each town's game is played at a striped pole with a pennant, in the town's own colour.
    for (const spot of MINIGAME_SPOTS.filter(g => g.town === town.id)) {
      const { x, z } = spotPoint(spot), colour = { 'fairy-village': '#7fd8f0', 'hot-spring': '#ff8a3a', oasis: '#f2c64a', 'ice-town': '#3a7bd5' }[town.id];
      const pole = CreateCylinder('game-pole', { height: 4.2, diameter: .22, tessellation: 8 }, scene); pole.position.set(x + 1.6, y + 2.1, z); add(kept, pole, '#b8b0a0');
      const flag = CreateBox('game-flag', { width: 1.6, height: .9, depth: .06 }, scene); flag.position.set(x + .8, y + 3.6, z); add(kept, flag, colour, .12);
      const mat = CreateCylinder('game-mat', { height: .06, diameter: 3.6, tessellation: 24 }, scene); mat.position.set(x, y + .03, z); add(kept, mat, colour, .04);
    }
    function landmark(t: Town): void {
      if (t.id === 'fairy-village') {
        const trunk = CreateCylinder('great-trunk', { height: 22, diameterTop: 3.2, diameterBottom: 6, tessellation: 12 }, scene); trunk.position.set(t.x, y + 11, t.z); solid(trunk, PhysicsShapeType.CYLINDER);
        const crown = CreateSphere('great-crown', { diameter: 18, segments: 8 }, scene); crown.position.set(t.x, y + 16, t.z); add(standIn, crown, '#3f8a44');
        for (let i = 0; i < 14; i++) {
          const a = i * 2.4, light = CreateSphere('fairy-light', { diameter: .5, segments: 4 }, scene);
          light.position.set(t.x + Math.sin(a) * (8 + i % 3), y + 3 + (i * 1.7) % 12, t.z + Math.cos(a) * (8 + i % 3)); add(kept, light, '#fff2a8', 1);
        }
      } else if (t.id === 'hot-spring') {
        for (const [dx, dz, r] of HOT_POOLS) {
          const pool = CreateCylinder('pool', { height: .3, diameter: r * 2, tessellation: 24 }, scene); pool.position.set(t.x + dx, y + .1, t.z + dz); add(kept, pool, '#8fd6d0', .35);
          const rim = CreateTorus('pool-rim', { diameter: r * 2 + .6, thickness: .8, tessellation: 24 }, scene); rim.position.set(t.x + dx, y + .2, t.z + dz); add(kept, rim, '#7d746b');
        }
        const hall = CreateBox('bathhouse-solid', { width: BATHHOUSE.width, height: 7, depth: BATHHOUSE.width * .62 }, scene); hall.position.set(t.x, y + 3.5, t.z + BATHHOUSE.dz); solid(hall, PhysicsShapeType.BOX);
      } else if (t.id === 'oasis') {
        const pond = CreateCylinder('pond', { height: .2, diameter: 22, tessellation: 32 }, scene); pond.position.set(t.x, y + .05, t.z); add(kept, pond, '#3f9fc4', .2);
        const palace = CreateBox('palace-solid', { width: OASIS_PALACE.width, height: 10, depth: OASIS_PALACE.depth }, scene); palace.position.set(t.x, y + 5, t.z + OASIS_PALACE.dz); solid(palace, PhysicsShapeType.BOX);
        const shell = CreateBox('palace', { width: OASIS_PALACE.width, height: 10, depth: OASIS_PALACE.depth }, scene); shell.position.copyFrom(palace.position); add(standIn, shell, '#e0bf86');
      } else {
        const tower = CreateCylinder('ice-tower', { height: 16, diameterTop: 2, diameterBottom: 6, tessellation: 6 }, scene); tower.position.set(t.x, y + 8, t.z); solid(tower, PhysicsShapeType.CYLINDER);
        const shell = CreateCylinder('ice-tower-stand-in', { height: 16, diameterTop: 2, diameterBottom: 6, tessellation: 6 }, scene); shell.position.copyFrom(tower.position); add(standIn, shell, '#9fd0f2', .3);
      }
    }
    const merged = merge(standIn, `town-${town.id}-stand-in`);
    if (merged) standIns.set(town.id, merged);
    if (kept.length) merge(kept, `town-${town.id}`);
  }
  const ready = Promise.all(CONTINENT_MODELS.map(kind => loadUnitModel(scene, `/continent/${kind}.glb`, kind))).then(loaded => {
    if (scene.isDisposed) return;
    const model = Object.fromEntries(CONTINENT_MODELS.map((kind, i) => [kind, loaded[i]])) as Record<ContinentModel, TownModel>;
    for (const town of TOWNS) {
      const y = townGround(town), lots = townLots(town);
      for (const lot of lots) {
        const m = model[lot.kind === 'post' ? 'post-office' : HOUSES[town.id]];
        m.place(lot.x, y, lot.z, fit(m, lot.width + 1, lot.depth + 1), lot.yaw);
      }
      if (town.id === 'fairy-village') model['great-tree'].place(town.x, y, town.z, 22, Math.PI);
      else if (town.id === 'hot-spring') { const m = model.bathhouse; m.place(town.x, y, town.z + BATHHOUSE.dz, fit(m, BATHHOUSE.width, BATHHOUSE.width * .62), Math.PI); }
      else if (town.id === 'oasis') {
        const m = model['oasis-palace']; m.place(town.x, y, town.z + OASIS_PALACE.dz, fit(m, OASIS_PALACE.width, OASIS_PALACE.depth), Math.PI);
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; model.palm.place(town.x + Math.sin(a) * 13.5, y, town.z + Math.cos(a) * 13.5, 8 + hash(i, 3) * 2, a * 3); }
      } else model['ice-tower'].place(town.x, y, town.z, 16, Math.PI);
      const growth = GROWTH[town.id];
      if (growth) {
        // A ring of growth round the town's edge, off the roads and clear of the houses.
        const [kind, tall] = growth, count = Math.round(town.radius * 1.1);
        for (let i = 0; i < count; i++) {
          const a = (i + hash(i, town.x) * .6) / count * Math.PI * 2, r = town.radius * (.95 + hash(i, town.z) * .3);
          const x = town.x + Math.sin(a) * r, z = town.z + Math.cos(a) * r;
          if (nearestRoad(x, z).distance < 7 || lots.some(l => Math.hypot(l.x - x, l.z - z) < 6)) continue;
          model[kind].place(x, y, z, tall * (.8 + hash(i, 9) * .4), a * 5);
        }
      }
      const standIn = standIns.get(town.id);
      if (standIn) { standIn.dispose(); meshes.splice(meshes.indexOf(standIn), 1); }
    }
  }).catch(cause => console.warn('Continent town models did not load; the towns keep their stand-ins.', cause));
  return { meshes, ready };
}
