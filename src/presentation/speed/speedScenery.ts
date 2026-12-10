import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Footing } from '../../domain/region/shoreMap';
import type { SpeedStage } from '../../domain/speed/speedStage';
import type { TownModel } from '../city/townModels';
import { createBeveledBox, createColumn, createDome } from '../palace/palaceArchitecture';
import type { PalaceMaterials } from '../palace/palaceMaterials';
import { merge } from './speedMerge';

/** The white city's buildings that dress a stage. */
export interface SceneryModels {
  readonly tower: TownModel;
  readonly townhouse: TownModel;
  readonly villa: TownModel;
  readonly wing: TownModel;
}
type RoutePoint = { readonly x: number; readonly z: number; readonly heading: number };
type Add = (mesh: Mesh, x: number, y: number, z: number, material: PBRMaterial, yaw?: number) => void;

/** Square shafts under the modelled crown, round ones under a little domed temple, and octagonal bastions with a square upper stage. */
type TowerKind = 'square' | 'round' | 'bastion';
const KINDS: readonly TowerKind[] = ['square', 'round', 'bastion'];
/** How far a shaft reaches down, and how tall the modelled crown stands on one ten metres wide. */
const SHAFT = 110, CROWN = 27;
/** Each kind's width at the sea, and how large the modelled crown is on it. */
const TOWER: Record<TowerKind, { readonly width: number; readonly crown: number }> = { square: { width: 10, crown: 1 }, round: { width: 10.4, crown: 0 }, bastion: { width: 15, crown: .84 } };

/** Builds parts around an origin and merges them, one mesh per material. */
function build(name: string, fill: (add: Add) => void): Mesh[] {
  const parts: Mesh[] = [];
  fill((mesh, x, y, z, material, yaw = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.material = material; parts.push(mesh); });
  return merge(name, parts);
}

/** One hidden set of meshes per kind, with the top of the shaft at the origin. */
function towerTemplates(scene: Scene, palace: PalaceMaterials, blocks: PBRMaterial): Record<TowerKind, Mesh[]> {
  const box = (w: number, h: number, d: number) => createBeveledBox('speed-tower', { width: w, height: h, depth: d }, scene);
  const drum = (diameter: number, height: number, sides = 24) => CreateCylinder('speed-tower', { diameter, height, tessellation: sides }, scene);
  const square = build('speed-tower-square', add => {
    add(box(10, SHAFT, 10), 0, -SHAFT / 2, 0, blocks);
    for (const y of [-34, -22, -10, 0]) add(box(11.4, .7, 11.4), 0, y, 0, palace.light);
    for (const face of [-1, 1]) for (const offset of [-2.5, 2.5]) for (const y of [-5, -16, -28]) {
      add(box(1.4, 4, .12), offset, y, face * 5.03, palace.recess); add(box(.12, 4, 1.4), face * 5.03, y, offset, palace.recess);
    }
  });
  const round = build('speed-tower-round', add => {
    add(drum(10.4, SHAFT), 0, -SHAFT / 2, 0, blocks);
    for (const y of [-34, -22, -10, 0]) add(drum(11.8, .7), 0, y, 0, palace.light);
    for (let k = 0; k < 6; k++) for (const y of [-5, -16, -28]) {
      const a = (k + .5) * Math.PI / 3;
      add(box(1.3, 4, .3), Math.sin(a) * 5.1, y, Math.cos(a) * 5.1, palace.recess, a);
    }
    // A ring of columns round a drum, under a slate dome and a gilt lantern.
    add(drum(12, 1), 0, .5, 0, palace.light); add(drum(7, 6, 16), 0, 4, 0, palace.stone);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; add(createColumn('speed-tower', { height: 6, radius: .38 }, scene), Math.sin(a) * 4.7, 1, Math.cos(a) * 4.7, palace.light); }
    add(drum(11.6, 1.2), 0, 7.6, 0, palace.light);
    add(createDome('speed-tower', { radius: 5.4, height: 4.8, segments: 24 }, scene), 0, 8.2, 0, palace.roof);
    add(drum(1.6, 1.8, 12), 0, 13.9, 0, palace.light); add(createDome('speed-tower', { radius: .9, height: 1.6, segments: 12 }, scene), 0, 14.8, 0, palace.gold);
  });
  const bastion = build('speed-tower-bastion', add => {
    const low = SHAFT - 16;
    add(drum(15, low, 8), 0, -16 - low / 2, 0, blocks, Math.PI / 8);
    for (const y of [-40, -64]) add(drum(15.6, .6, 8), 0, y, 0, palace.light, Math.PI / 8);
    add(drum(15.8, .6, 8), 0, -16.8, 0, palace.light, Math.PI / 8); add(drum(16.8, 1.1, 8), 0, -16, 0, palace.light, Math.PI / 8);
    add(box(8.4, 16, 8.4), 0, -8, 0, blocks);
    for (const y of [-8, 0]) add(box(9.4, .6, 9.4), 0, y, 0, palace.light);
    for (const face of [-1, 1]) for (const offset of [-2, 2]) {
      add(box(1.2, 4, .12), offset, -4.5, face * 4.23, palace.recess); add(box(.12, 4, 1.2), face * 4.23, -4.5, offset, palace.recess);
    }
  });
  const templates = { square, round, bastion };
  for (const meshes of Object.values(templates)) for (const mesh of meshes) mesh.isVisible = false;
  return templates;
}

/** Palace towers standing in the sea off both sides of the route, one to run towards at the end, and any the route circles. */
export function createTowers(scene: Scene, stage: SpeedStage, palace: PalaceMaterials, blocks: PBRMaterial, centre: readonly RoutePoint[], model: TownModel): Footing[] {
  const templates = towerTemplates(scene, palace, blocks), footings: Footing[] = [];
  /** `top` is about where the crown's dome reaches. */
  const raise = (kind: TowerKind, x: number, top: number, z: number, turn: number, scale = 1) => {
    const { width, crown } = TOWER[kind], shaft = top - (CROWN - 10) * scale;
    footings.push({ x, z, width: width * scale, depth: width * scale, turn });
    if (crown) model.place(x, shaft + .3 * scale, z, CROWN * crown * scale, turn + Math.PI);
    for (const template of templates[kind]) {
      const mesh = template.createInstance(template.name);
      mesh.position.set(x, shaft, z); mesh.rotation.y = turn; mesh.scaling.setAll(scale); mesh.isPickable = false; mesh.freezeWorldMatrix();
    }
  };
  const clear = (x: number, z: number, room: number) => !centre.some(p => Math.hypot(p.x - x, p.z - z) < room);
  for (let s = 40, i = 0; s < stage.length; s += 55, i++) {
    const at = stage.at(s), d = (i % 2 ? 1 : -1) * (34 + i * 29 % 60), { x, z } = stage.position(s, d, 0);
    if (clear(x, z, 26)) raise(KINDS[(i * 7 + Math.floor(i / 3)) % 3], x, at.y + 2 + i * 17 % 30, z, at.heading, .85 + i * 5 % 7 * .06);
  }
  const end = stage.at(stage.length);
  raise('square', end.x + Math.sin(end.heading) * 60, end.y + 45, end.z + Math.cos(end.heading) * 60, end.heading, 2.6);
  if (stage.circled) {
    const [from, to] = stage.circled, ring = centre.slice(Math.ceil(from / 10), Math.floor(to / 10)), mean = (axis: 'x' | 'z') => ring.reduce((sum, p) => sum + p[axis], 0) / ring.length;
    raise('square', mean('x'), stage.at(from).y + 34, mean('z'), 0, 4);
  }
  return footings;
}

/** How far off the route the city stands, and how far away it may still be seen. */
const CITY = { clear: 340, sight: 1300 } as const;

/**
 * Where the city stands: off the whole route, in the direction the route looks most often.
 * Each sample of the route scores a place it faces, the nearer the more.
 */
export function cityPlace(centre: readonly RoutePoint[]): { x: number; z: number; yaw: number } {
  const mid = { x: centre.reduce((sum, p) => sum + p.x, 0) / centre.length, z: centre.reduce((sum, p) => sum + p.z, 0) / centre.length };
  const radius = Math.max(...centre.map(p => Math.hypot(p.x - mid.x, p.z - mid.z))) + CITY.clear;
  let best = { score: -1, x: 0, z: 0 };
  for (let k = 0; k < 36; k++) {
    const a = k / 36 * Math.PI * 2, x = mid.x + Math.sin(a) * radius, z = mid.z + Math.cos(a) * radius;
    let score = 0;
    for (const p of centre) {
      const dx = x - p.x, dz = z - p.z, distance = Math.hypot(dx, dz);
      if (distance < CITY.sight && (dx * Math.sin(p.heading) + dz * Math.cos(p.heading)) / distance > .75) score += 1 - distance / CITY.sight;
    }
    if (score > best.score) best = { score, x, z };
  }
  return { x: best.x, z: best.z, yaw: Math.atan2(mid.x - best.x, mid.z - best.z) };
}

/** The white royal city on its island, far out to sea: terraces of houses climbing to a domed palace ringed by towers. */
export function createSkyline(scene: Scene, palace: PalaceMaterials, centre: readonly RoutePoint[], models: SceneryModels, seaY: number): void {
  const { x: cx, z: cz, yaw } = cityPlace(centre);
  const at = (a: number, r: number) => [cx + Math.sin(a) * r, cz + Math.cos(a) * r] as const;
  const drum = (diameter: number, height: number, sides = 48) => CreateCylinder('speed-city', { diameter, height, tessellation: sides }, scene);
  // Terraces: a rocky island with a quay, two walled steps and the palace's plateau.
  const tiers = [{ r: 165, top: 6 }, { r: 118, top: 22 }, { r: 70, top: 40 }] as const;
  for (const mesh of build('speed-city', add => {
    add(CreateCylinder('speed-city', { diameterTop: 330, diameterBottom: 380, height: 22, tessellation: 48 }, scene), cx, seaY - 5, cz, palace.aged);
    for (const [i, { r, top }] of tiers.entries()) {
      if (i) add(drum(r * 2, top - tiers[i - 1].top), cx, seaY + (top + tiers[i - 1].top) / 2, cz, palace.stone);
      add(drum(r * 2 + 4, 1.2), cx, seaY + top + .6, cz, palace.light);
    }
    // Solid backs for the rings of houses, which have open windows.
    add(drum(286, 10), cx, seaY + 6 + 5, cz, palace.stone); add(drum(196, 10), cx, seaY + 22 + 5, cz, palace.stone);
    // The palace's great dome on a colonnaded drum.
    const floor = seaY + 40;
    add(drum(34, 22), cx, floor + 11, cz, palace.light);
    for (let k = 0; k < 16; k++) { const [x, z] = at(k * Math.PI / 8, 18.5); add(createColumn('speed-city', { height: 14, radius: .9 }, scene), x, floor, z, palace.light); }
    add(drum(41, 2), cx, floor + 15, cz, palace.light);
    add(createDome('speed-city', { radius: 17, height: 15, segments: 32 }, scene), cx, floor + 22, cz, palace.roof);
    add(drum(4, 5, 12), cx, floor + 39.5, cz, palace.light); add(createDome('speed-city', { radius: 2.4, height: 3, segments: 12 }, scene), cx, floor + 42, cz, palace.gold);
  })) mesh.freezeWorldMatrix();

  const { tower, townhouse, villa, wing } = models;
  /** A ring of houses facing out to sea, leaving gaps at `skip` angles. */
  const houses = (r: number, top: number, height: number, skip: readonly number[]) => {
    const kinds = [townhouse, villa, townhouse];
    for (let a = 0, i = 0; a < Math.PI * 2 - .02; i++) {
      const model = kinds[i % 3], tall = height * (1 + (i * 7 % 5) * .06), step = model.width * tall * 1.04 / r;
      if (!skip.some(gap => Math.abs(Math.atan2(Math.sin(a - gap), Math.cos(a - gap))) < 10 / r)) { const [x, z] = at(a + step / 2, r); model.place(x, seaY + top, z, tall, a + step / 2); }
      a += step;
    }
  };
  const harbour = Array.from({ length: 8 }, (_, k) => yaw + (k + .5) * Math.PI / 4);
  for (const a of harbour) { const [x, z] = at(a, 158); tower.place(x, seaY + 6, z, 30, a); }
  houses(147, 6, 12, harbour); houses(105, 22, 13, []);
  const height = Math.min(22, 52 / wing.width);
  for (let k = 0; k < 4; k++) { const a = yaw + k * Math.PI / 2, [x, z] = at(a, 40); wing.place(x, seaY + 40, z, height, a); }
  for (let k = 0; k < 6; k++) { const a = yaw + (k + .5) * Math.PI / 3, [x, z] = at(a, 60); tower.place(x, seaY + 40, z, 38, a); }
}
