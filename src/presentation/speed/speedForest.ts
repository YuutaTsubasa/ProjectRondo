import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { DreamScene, Obstacle, Road } from '../../domain/speed/speedStage';
import { rng } from '../../domain/math/rng';
import { createNaturalFoliage } from '../babylon/naturalFoliage';
import { grassMaterial, grassMesh } from '../babylon/scatter';
import { applyWind } from '../babylon/wind';
import { SPEED_SEA_Y, propObstacle, type SpeedKit } from './speedKit';
import { merge } from './speedMerge';
import { circledTower, type SceneryModels } from './speedScenery';
import { SWING, hash, hideInHaze } from './speedDream';
import { STRETCH, flowers, planks, scatter, type Place } from './speedOutdoors';

const CHUNK = 80;
/** Past this the forest's mist has swallowed whatever stands there. */
const MIST = 640;
/** How deep a road hangs, and how far a mushroom's cap reaches past the road on it. */
const DEEP = { path: 2.2, boards: .5 } as const, BRIM = 2.4;
/** The banks beside the path: how far they reach, and at what distances from its edge their ground is worked out. */
const BANK = [0, 2.5, 6, 11, 17, 24, 31, 36, 40] as const;
/** Which acts run on boards; the others are paths of earth or bark. */
const BOARDS: readonly DreamScene[] = ['lake', 'canopy', 'great-tree'];

const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/** Smooth noise that repeats every `cells`, 0 to 1. */
function tiled(cells: number, seed: number): (x: number, y: number) => number {
  const random = rng(seed), grid = Array.from({ length: cells * cells }, () => random()), at = (x: number, y: number) => grid[((y % cells) + cells) % cells * cells + ((x % cells) + cells) % cells];
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), tx = smooth(x - ix), ty = smooth(y - iy);
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  };
}
/** A matt material drawn pixel by pixel, that keeps the UVs its meshes were made with. `draw` gets a place from 0 to 1. */
function drawn(kit: SpeedKit, name: string, size: number, draw: (u: number, v: number) => readonly [number, number, number]): PBRMaterial {
  const bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) bytes.set([...draw(x / size, y / size).map(value => Math.max(0, Math.min(255, value))), 255], (y * size + x) * 4);
  const texture = RawTexture.CreateRGBATexture(bytes, size, size, kit.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE; texture.anisotropicFilteringLevel = 8;
  const material = new PBRMaterial(name, kit.scene);
  material.albedoTexture = texture; material.roughness = .9; material.metallic = 0; material.environmentIntensity = .35;
  material.metadata = { alongRoute: true };
  return material;
}
/** Bark: broad ridges wandering up the trunk, deep between them, with moss in the hollows. */
function barkMaterial(kit: SpeedKit): PBRMaterial {
  const wander = tiled(4, 71), fine = tiled(32, 72), patches = tiled(6, 73);
  return drawn(kit, 'speed-bark-ridged', 512, (u, v) => {
    const bent = u * 9 + (wander(u * 4, v * 4) - .5) * 1.7, ridge = Math.abs((bent - Math.floor(bent)) * 2 - 1), grain = fine(u * 32, v * 8 * 4);
    const tone = .5 + smooth(ridge * 1.5) * .42 + (grain - .5) * .22, moss = smooth((patches(u * 6, v * 6) - .58) * 5) * .55;
    return [[148, 116], [114, 138], [84, 62]].map(([bark, green]) => (bark + (green - bark) * moss) * tone * 1.12) as [number, number, number];
  });
}
/** Trodden earth, with small stones and fallen leaves in it. */
function earthMaterial(kit: SpeedKit): PBRMaterial {
  const broad = tiled(4, 81), middle = tiled(14, 82), fine = tiled(90, 83), random = rng(84);
  const bits = Array.from({ length: 80 }, () => ({ u: random(), v: random(), r: .006 + random() * .011, stone: random() < .55, tone: .85 + random() * .3 }));
  return drawn(kit, 'forest-earth', 256, (u, v) => {
    const bit = bits.find(b => Math.hypot(Math.min(Math.abs(u - b.u), 1 - Math.abs(u - b.u)), Math.min(Math.abs(v - b.v), 1 - Math.abs(v - b.v))) < b.r);
    if (bit) return (bit.stone ? [186, 176, 152] : [150, 158, 76]).map(value => value * bit.tone) as [number, number, number];
    const tone = .8 + broad(u * 4, v * 4) * .2 + middle(u * 14, v * 14) * .13 + (fine(u * 90, v * 90) - .5) * .12;
    return [183 * tone, 147 * tone, 100 * tone];
  });
}

/** A trunk of a given foot radius and height, flaring into buttressed roots, its foot at the origin. */
function trunkMesh(kit: SpeedKit, name: string, radius: number, height: number, bark: PBRMaterial, sides = 14): Mesh {
  const profile = [[1.9, 0], [1.35, 1.6], [1.08, 5], [1, 11], [.92, height * .4], [.84, height * .7], [.72, height]] as const;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [], normals: number[] = [], round = Math.max(1, Math.round(radius * .9)), wide = sides + 1;
  for (const [r, y] of profile) for (let i = 0; i < wide; i++) {
    const a = i / sides * Math.PI * 2, swell = 1 + .16 * Math.sin(a * 5) * (1 - smooth(y / 14)) + .04 * Math.sin(a * 3 + y * .12);
    positions.push(Math.cos(a) * r * radius * swell, y, Math.sin(a) * r * radius * swell); uvs.push(i / sides * round, y / 7);
  }
  for (let ring = 0; ring + 1 < profile.length; ring++) for (let i = 0; i < sides; i++) { const k = ring * wide + i; indices.push(k, k + 1, k + wide, k + 1, k + wide + 1, k + wide); }
  VertexData.ComputeNormals(positions, indices, normals);
  // The two edges of the seam are one line on the trunk, and are lit as one. Outward, whichever way the faces wound.
  const out = Math.sign(normals[0] * positions[0] + normals[2] * positions[2]) || 1;
  for (let i = 0; i < normals.length; i++) normals[i] *= out;
  for (let ring = 0; ring < profile.length; ring++) for (let k = 0; k < 3; k++) { const a = ring * wide * 3 + k, b = a + sides * 3, mean = (normals[a] + normals[b]) / 2; normals[a] = normals[b] = mean; }
  const mesh = new Mesh(name, kit.scene);
  Object.assign(new VertexData(), { positions, normals, uvs, indices: out < 0 ? indices.reverse() : indices }).applyToMesh(mesh);
  mesh.material = bark; mesh.isPickable = false;
  return mesh;
}

/** The row of springy mushrooms a spring is in the forest, over the whole width of its road. */
export function forestLauncher(kit: SpeedKit, models: SceneryModels, s: number, half: number): void {
  const model = models.props!['bounce-mushroom']!, count = Math.max(1, Math.round(half * 2 / 3.6)), wide = (half * 2 - .4) / count, tall = wide / model.width, at = kit.stage.at(s);
  for (let i = 0; i < count; i++) {
    const p = kit.stage.position(s, -half + .2 + (i + .5) * wide, at.y - tall * .18);
    model.place(p.x, p.y, p.z, tall, at.heading + i * 2.1);
  }
}

/**
 * A dream of the fairy forest, grown along the route: a mossy path between banks and great trees; a hollow of mushrooms
 * whose caps are the road; boards over a lake in the mist; bridges between tree houses; shelves of bark round the
 * greatest tree; and a bough of its crown. What is in the way is red, what is slid under is blue, as everywhere.
 */
export function dressForest(kit: SpeedKit, models: SceneryModels, bright: PBRMaterial): Mesh[] {
  const { scene, stage, place, box, strip, centre } = kit, scenes = stage.scenes ?? [], trees = models.forest!, props = models.props!;
  const sceneAt = (s: number): DreamScene => [...scenes].reverse().find(([from]) => s >= from)?.[1] ?? 'grove';
  const bark = barkMaterial(kit), boards = planks(kit), wood = kit.paint('forest-wood', '#7d5a3c', .04), rope = kit.paint('forest-rope', '#c9ad7c', .05);
  const tufty = tiled(48, 91), broadly = tiled(6, 92), moss = drawn(kit, 'forest-moss', 128, (u, v) => { const tone = .72 + tufty(u * 48, v * 48) * .4 + broadly(u * 6, v * 6) * .16; return [122 * tone, 162 * tone, 66 * tone]; });
  const pale = kit.paint('forest-pale', '#efe3c8', .1), cap = kit.paint('forest-cap', '#e9a03c', .1), blush = kit.paint('forest-blush', '#d77a9a', .1), gill = kit.paint('forest-gill', '#e9d3b0', .1);
  const lamp = kit.paint('forest-lamp', '#ffe08a', 1.3), vine = kit.paint('forest-vine', '#8cc63f', .3), leaf = kit.paint('forest-leaf', '#4f8f3a', .06), blue = kit.paint('forest-blue', '#3f6fe0', .5);
  const earth = earthMaterial(kit);
  const hazed: AbstractMesh[] = [];
  /** Every part, merged by material and by stretch of route. */
  const parts = new Map<number, Mesh[]>(), add = (s: number, ...meshes: Mesh[]) => { const key = Math.floor(s / CHUNK); (parts.get(key) ?? parts.set(key, []).get(key)!).push(...meshes); };
  /** A round thing standing on the route's frame. */
  const drum = (top: number, bottom: number, height: number, material: PBRMaterial, sides = 9) => { const mesh = CreateCylinder('forest-drum', { diameterTop: top, diameterBottom: bottom, height, tessellation: sides }, scene); mesh.material = material; return mesh; };
  /** How much of the side-on view's clearing a place is in: 1 all along such a stretch, easing out past its ends. */
  const clearing = (s: number) => { let most = 0; for (const { from, to } of stage.sides) most = Math.max(most, 1 - smooth(Math.max(from - s, s - to, 0) / SWING)); return most; };
  /** Far enough from every other part of the route, and from the side-on cameras that look at one. */
  const clear = (x: number, z: number, room: number, s?: number) => !centre.some(p => (s === undefined || Math.abs(p.s - s) > SWING) && Math.hypot(p.x - x, p.z - z) < room + (stage.side(p.s) ? 16 : 0));
  /** Whether a road is a mushroom's cap. */
  const onCap = (road: Road) => stage.springs.some(p => p.guided && p.s > road.from && p.s < road.to && road.to - road.from < 40);

  // The road.
  for (const [index, road] of stage.roads.entries()) {
    const { half } = road;
    if (onCap(road)) { growCap(road); continue; }
    for (let from = road.from; from < road.to; from += CHUNK) {
      const end = Math.min(road.to, from + CHUNK), made: Mesh[] = [], steps: [number, number, boolean][] = [];
      for (let s = from; s < end; s += 4) steps.push([s, Math.min(end, s + 4), BOARDS.includes(sceneAt(s))]);
      const planked = steps.filter(([, , b]) => b), earthy = steps.filter(([, , b]) => !b);
      if (planked.length) {
        made.push(strip(boards, t => planked.forEach(([a, b]) => t.add(a, b, [-half, 0], [half, 0], 0, 1))));
        made.push(strip(wood, t => planked.forEach(([a, b]) => {
          for (const side of [-1, 1]) {
            // A log along each edge.
            t.add(a, b, [side * (half - .3), .16], [side * (half + .1), .16], 0, 1); t.add(a, b, [side * (half - .3), 0], [side * (half - .3), .16], -side, 0);
            t.add(a, b, [side * (half + .1), .16], [side * (half + .1), -DEEP.boards], side, 0);
          }
          t.add(a, b, [-half, -DEEP.boards], [half, -DEEP.boards], 0, -1);
        })));
        // Rope rails on posts; side-on they would stand between the camera and the knight.
        const roped = planked.filter(([a]) => !stage.side(a));
        if (roped.length) made.push(strip(rope, t => roped.forEach(([a, b]) => { for (const side of [-1, 1]) for (const h of [.55, .95]) { t.add(a, b, [side * (half - .06), h], [side * (half - .06), h + .07], side, 0); t.add(a, b, [side * (half - .1), h], [side * (half - .1), h + .07], -side, 0); } })));
        for (const [a] of roped) for (const side of [-1, 1]) made.push(place(drum(.16, .2, 1.15, wood, 7), a + 2, side * (half - .08), .55));
      }
      if (earthy.length) {
        made.push(strip(earth, t => earthy.forEach(([a, b]) => { t.add(a, b, [-half, 0], [half, 0], 0, 1); t.add(a, b, [-half, -DEEP.path], [half, -DEEP.path], 0, -1); })));
        made.push(strip(moss, t => earthy.forEach(([a, b]) => {
          for (const side of [-1, 1]) {
            t.add(a, b, [side * (half - .55), .02], [side * (half - .1), .2], -side * .4, 1); t.add(a, b, [side * (half - .1), .2], [side * (half + .7), .05], side * .3, 1);
            t.add(a, b, [side * (half + .7), .05], [side * (half + .5), -.9], side, 0);
          }
        })));
        made.push(strip(bark, t => earthy.forEach(([a, b]) => { for (const side of [-1, 1]) t.add(a, b, [side * (half + .5), -.9], [side * half, -DEEP.path], side, 0); })));
      }
      for (const edge of [road.from, road.to]) if (edge >= from && edge <= end) {
        const inward = edge === road.from ? 1 : -1, tall = BOARDS.includes(sceneAt(edge - (inward < 0 ? 1 : 0))) ? DEEP.boards : DEEP.path;
        made.push(place(box(half * 2 + .2, tall, .5, wood), edge + inward * .25, 0, -tall / 2 - .02));
      }
      for (const mesh of merge(`speed-path-${index}-${from}`, made)) { mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s: (from + end) / 2, mesh }); hazed.push(mesh); }
    }
  }
  /** A great mushroom whose cap is the road: flat on top, drooping at the brim, with gills under it and a stem down into the mist. */
  function growCap(road: Road): void {
    const s = (road.from + road.to) / 2, reach = (road.to - road.from) / 2, r = reach + BRIM, at = stage.at(s), slope = Math.atan(at.slope);
    const dome = CreateLathe('forest-cap', { shape: [[0, 0], [reach, 0], [reach + BRIM * .5, -.35], [r, -1.5], [r + .1, -2.3]].map(([x, y]) => new Vector3(x, y, 0)), tessellation: 36, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const under = CreateLathe('forest-gills', { shape: [[r + .1, -2.3], [r * .6, -2.6], [1.6, -4.4]].map(([x, y]) => new Vector3(x, y, 0)), tessellation: 36, sideOrientation: Mesh.DOUBLESIDE }, scene);
    dome.material = cap; under.material = gill;
    const made = [dome, under];
    // Cream spots: flat ones on top off the line that is run along, and bigger ones over the brim.
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4 + road.from, out = r * (.5 + hash(k + road.from) * .42), y = out > reach ? -.35 * (out - reach) / (BRIM * .5) : 0;
      if (Math.abs(Math.sin(a) * out) < road.half * .5) continue;
      const spot = drum(1.4 + hash(k * 3.1) * 1.6, 1.8 + hash(k * 3.1) * 1.8, .12, pale, 14); spot.position.set(Math.sin(a) * out, y + .02, Math.cos(a) * out); made.push(spot);
    }
    const stem = drum(3.2, 5, at.y - SPEED_SEA_Y + 2, pale, 14); stem.position.y = -4 - (at.y - SPEED_SEA_Y + 2) / 2 + .6; made.push(stem);
    const skirt = drum(3.6, 6.4, 1.6, gill, 18); skirt.position.y = -6.4; made.push(skirt);
    for (const mesh of made) { mesh.bakeCurrentTransformIntoVertices(); if (mesh !== stem && mesh !== skirt) { mesh.rotation.x = -slope; mesh.bakeCurrentTransformIntoVertices(); } place(mesh, s, 0, 0); }
    for (const mesh of merge(`speed-cap-${road.from}`, made)) { mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s, mesh }); hazed.push(mesh); }
  }

  // The banks the path runs between, in the grove, the hollow and out along the crown.
  /** How high the bank stands over the route, `out` metres from the road's edge on one side. */
  const bankHeight = (s: number, side: number, out: number) => {
    const open = clearing(s), roll = Math.sin(s * .045 + side * 2) * Math.cos(out * .13 + s * .02) * 1.6 * smooth(out / 14), hill = out * .1 + roll;
    // Side-on, the far bank rises behind the knight and the near one falls away under the camera.
    const seen = side < 0 ? out * .32 + roll : -Math.min(10, out * 1.4) + roll * .3;
    // It falls away where it ends short of a gap or the mushrooms, rather than being cut off.
    const ends = Math.min(...[4, 9, 15, 22].filter(d => !banked(s - d) || !banked(s + d)), 26) - 4;
    return -.1 + hill * (1 - open) + seen * open - 30 * smooth((out - 27) / 14) - 24 * (1 - smooth(ends / 22)) * smooth(out / 9);
  };
  const banked = (s: number) => { const at = sceneAt(s); return (at === 'grove' || at === 'hollow') && !stage.roads.some(r => onCap(r) && s > r.from - 18 && s < r.to + 18) && clear3(s); };
  function clear3(s: number): boolean { const at = stage.at(s); return !centre.some(p => Math.abs(p.s - s) > 120 && Math.hypot(p.x - at.x, p.z - at.z) < 60); }
  const turf = new StandardMaterial('speed-forest-turf', scene);
  turf.diffuseColor = new Color3(1, 1, 1); turf.emissiveColor = new Color3(.2, .22, .16); turf.specularColor = Color3.Black(); turf.backFaceCulling = false;
  const detail = new Texture('/textures/meadow-detail.png', scene); detail.gammaSpace = false;
  turf.detailMap.texture = detail; turf.detailMap.isEnabled = true; turf.detailMap.diffuseBlendLevel = 1; turf.detailMap.bumpLevel = 0;
  for (let from = 0; from < stage.length; from += CHUNK) for (const side of [-1, 1]) {
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [], rows: number[] = [];
    for (let s = from; s <= Math.min(stage.length, from + CHUNK); s += 5) {
      if (!banked(s)) { rows.push(-1); continue; }
      rows.push(positions.length / 3);
      const at = stage.at(s), half = stage.laneHalf(s) + .55;
      // First the face down into whatever gap the path jumps over.
      for (const [k, out] of [0, ...BANK].entries()) {
        const over = k === 0 ? -14 : bankHeight(s, side, out), p = stage.position(s, side * (half + out), at.y + over), patch = (Math.sin(p.x * .13) * Math.cos(p.z * .11) + 1) / 2;
        const down = k === 0 || out > 30 ? 1 : 0, green = [.36 + patch * .2, .58 + patch * .1, .22 + patch * .04], soil = [.42, .34, .24];
        positions.push(p.x, Math.max(p.y, SPEED_SEA_Y - 4), p.z); uvs.push(p.x / 7, p.z / 7); colors.push(...green.map((v, i) => v + (soil[i] - v) * down), 1);
      }
    }
    const wide = BANK.length + 1;
    rows.slice(1).forEach((row, i) => { const last = rows[i]; if (row < 0 || last < 0) return; for (let k = 0; k + 1 < wide; k++) indices.push(last + k, last + k + 1, row + k, last + k + 1, row + k + 1, row + k); });
    if (!indices.length) continue;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    let up = 0; for (let i = 1; i < normals.length; i += 3) up += normals[i];
    if (up < 0) for (let i = 0; i < normals.length; i++) normals[i] *= -1;
    const mesh = new Mesh(`speed-bank-${from}-${side}`, scene);
    Object.assign(new VertexData(), { positions, normals, colors, uvs, indices }).applyToMesh(mesh);
    mesh.material = turf; mesh.isPickable = false; mesh.freezeWorldMatrix(); kit.receivers.push(mesh); hazed.push(mesh);
  }
  /** A leafy bush about two metres across, bright as new leaves. */
  function bush(name: string, seed: number): Mesh {
    const mesh = createNaturalFoliage(scene, name, [{ center: [0, .5, 0], radius: [.95, .6, .95], sprays: 44 }, { center: [.5, .35, .3], radius: [.6, .45, .6], sprays: 20 }], seed), leaves = mesh.material as StandardMaterial;
    leaves.diffuseColor.set(1.4, 1.9, 1); leaves.emissiveColor.set(.18, .32, .08);
    return mesh;
  }
  /** Places on the banks, between two distances from the road's edge. */
  const onBanks = (seed: number, every: number, near: number, far: number, scale: () => number): Place[] => {
    const random = rng(seed), places: Place[] = [];
    for (let s = random() * every; s < stage.length; s += every * (.5 + random())) {
      const side = random() < .5 ? -1 : 1, out = near + random() * (far - near);
      if (!banked(s) || !banked(s + 5) || !banked(s - 5)) continue;
      const p = stage.position(s, side * (stage.laneHalf(s) + .55 + out), stage.at(s).y + bankHeight(s, side, out));
      places.push([p.x, p.y, p.z, random() * 6.3, scale(), Math.floor(s / STRETCH)]);
    }
    return places;
  };
  const blades = grassMaterial(scene); blades.diffuseColor.set(1, 1.2, .8); blades.emissiveColor.set(.1, .15, .05); applyWind(blades, .43, .06);
  const random = rng(33);
  scatter(kit, grassMesh(scene, blades), onBanks(51, .22, .3, 18, () => 1.9 + random() * 1.8), false);
  scatter(kit, flowers(kit, 'speed-forest-flowers', '#fffdf4', '#c9a4ff'), onBanks(52, 1.1, .8, 20, () => 1.6 + random() * 1.3), false);
  scatter(kit, flowers(kit, 'speed-forest-daisies', '#ffffff', '#ffd3ea'), onBanks(54, 1.6, .5, 6, () => 1.7 + random() * 1.2), false);
  scatter(kit, bush('speed-forest-bush', 17), onBanks(53, 5, 3, 24, () => .8 + random() * 1.4), true);

  // Houses, trees and glowing mushrooms on the banks.
  for (let s = 16, i = 0; s < stage.length; s += 11, i++) {
    if (!banked(s - 6) || !banked(s + 6)) continue;
    const side = i % 2 ? 1 : -1, open = clearing(s), pick = hash(i * 3.7);
    // Nothing stands between a side-on camera and the knight.
    if (open > .02 && side > 0) continue;
    const stand = (kind: keyof typeof trees, out: number, tall: number, yaw: number) => {
      const p = stage.position(s, side * (stage.laneHalf(s) + .55 + out), stage.at(s).y + bankHeight(s, side, out) - .25);
      hazed.push(trees[kind].place(p.x, p.y, p.z, tall, yaw));
    };
    const face = stage.at(s).heading + side * Math.PI / 2;
    if (sceneAt(s) === 'hollow') { stand(i % 4 === 0 ? 'mushroom-house' : 'glow-mushrooms', 6 + hash(i) * 9, i % 4 === 0 ? 8 + hash(i + .4) * 3 : 3.5 + hash(i + .4) * 6, face + hash(i)); if (i % 3 === 0) stand('great-tree', 22, 18 + hash(i) * 6, face); }
    else if (pick < .3) stand('great-tree', 13 + hash(i) * 8, 15 + hash(i + .4) * 8, face + hash(i) - .5);
    else if (pick < .52) stand('mushroom-house', 8 + hash(i) * 5, 7 + hash(i + .4) * 3, face);
    else stand('glow-mushrooms', 3 + hash(i) * 6, 2.2 + hash(i + .4) * 3, hash(i) * 6);
  }

  // The great trees the forest is made of, standing in the mist on both sides, their leaves far overhead.
  const giants: Record<'low' | 'high', Place[]> = { low: [], high: [] };
  for (let s = 10, i = 0; s < stage.length + 80; s += 17, i++) {
    const side = i % 2 ? 1 : -1, near = i % 4 < 2, d = side * (stage.laneHalf(s) + (near ? 24 : 48) + hash(i) * 26), p = stage.position(s, d, 0), size = .88 + hash(i + .3) * .4;
    if (!clear(p.x, p.z, 20)) continue;
    // Their crowns must clear every part of the route that comes near them: those by the high acts are twice as tall.
    const over = Math.max(...centre.filter(c => Math.hypot(c.x - p.x, c.z - p.z) < 60).map(c => c.y), stage.at(s).y);
    giants[over > 26 ? 'high' : 'low'].push([p.x, SPEED_SEA_Y - 3, p.z, hash(i) * 6, size, Math.floor(s / STRETCH)]);
  }
  for (const [kind, tall] of [['low', 78], ['high', 156]] as const) {
    const leafy = createNaturalFoliage(scene, `speed-great-leaves-${kind}`, ([[0, -2, 0, 13, 6, 150], [9, -8, 4, 8, 4.5, 70], [-8, -6, -6, 8, 4.5, 70], [-3, -12, 10, 7, 4, 55]] as const).map(([x, y, z, wide, high, sprays]) => ({ center: [x, tall + y, z] as const, radius: [wide, high, wide] as const, sprays })), 4411), leaves = leafy.material as StandardMaterial;
    leaves.diffuseColor.set(1.35, 1.7, 1); leaves.emissiveColor.set(.2, .34, .1);
    scatter(kit, trunkMesh(kit, `speed-great-trunk-${kind}`, 3.1, tall, bark), giants[kind], true); scatter(kit, leafy, giants[kind], false);
  }

  // Great mushrooms, out of the mist behind the ones that are run over: the hollow is full of them.
  const wild = (x: number, y: number, z: number, r: number, hat: PBRMaterial, seed: number) => {
    const shape = [[0, r * .5], [r * .45, r * .43], [r * .8, r * .22], [r, -r * .08], [r * .97, -r * .2], [r * .5, -r * .12], [r * .16, -r * .3]].map(([a, b]) => new Vector3(a, b, 0));
    const top = CreateLathe('forest-wild', { shape, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene), tall = y - SPEED_SEA_Y + 3, stem = drum(r * .3, r * .46, tall, pale, 12), made = [top, stem];
    top.material = hat; stem.position.y = -r * .15 - tall / 2;
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + seed * 6, out = .3 + hash(seed + k) * .55, high = out < .45 ? .43 : out < .8 ? .43 - (out - .45) * .6 : .22 - (out - .8) * 1.5, spot = CreateSphere('forest-spot', { diameter: r * (.14 + hash(seed + k * 3) * .16), segments: 6 }, scene);
      spot.scaling.y = .35; spot.position.set(Math.sin(a) * out * r, high * r, Math.cos(a) * out * r); spot.material = pale; made.push(spot);
    }
    for (const mesh of made) { mesh.bakeCurrentTransformIntoVertices(); mesh.position.set(x, y, z); }
    return made;
  };
  for (let s = 0, i = 0; s < stage.length; s += 9, i++) {
    const kind = sceneAt(s);
    if (kind !== 'hollow' && kind !== 'lake' || kind === 'lake' && i % 3) continue;
    const side = kind === 'hollow' || i % 2 ? -1 : 1, out = (banked(s) ? 44 : 16) + hash(i * 1.3) * (banked(s) ? 26 : 42), p = stage.position(s, side * (stage.laneHalf(s) + out), 0), size = 4 + hash(i * 1.9) * 6;
    if (!clear(p.x, p.z, size + 7, s)) continue;
    add(s, ...wild(p.x, stage.at(s).y - 5 + hash(i * 2.3) * (4 + out * .35), p.z, size, [blush, cap, gill][i % 3], hash(i)));
  }

  // The lake: lily pads and islets on the water, and legs under the boards.
  for (let s = scenes.find(([, k]) => k === 'lake')?.[0] ?? Infinity, i = 0; s < stage.length && sceneAt(s) === 'lake'; s += 9, i++) {
    const at = stage.at(s), sea = SPEED_SEA_Y - at.y, road = stage.roadAt(s), side = i % 2 ? 1 : -1;
    if (road && !onCap(road)) for (const d of [-1, 1]) add(s, place(drum(.5, .7, -sea + 3, wood, 8), s, d * (road.half - .5), (sea - 3) / 2 - .3));
    const d = side * (stage.laneHalf(s) + 5 + hash(i) * 34), p = stage.position(s, d, 0);
    if (!clear(p.x, p.z, 10, s)) continue;
    const pad = drum(3 + hash(i + .1) * 5, 3 + hash(i + .1) * 5, .18, hash(i + .5) > .5 ? leaf : moss, 18); add(s, place(pad, s, d, sea + .15));
    if (hash(i + .8) > .6) add(s, place(lotus(), s, d, sea + .2));
    if (i % 7 === 3) { const q = stage.position(s, side * (34 + hash(i) * 20), SPEED_SEA_Y); if (clear(q.x, q.z, 22)) {
      const isle = drum(9, 15, 3.4, moss, 11); isle.position.set(q.x, SPEED_SEA_Y + .4, q.z); add(s, isle);
      hazed.push(trees[i % 2 ? 'mushroom-house' : 'great-tree'].place(q.x, SPEED_SEA_Y + 1.9, q.z, i % 2 ? 8 : 17, at.heading + side * Math.PI / 2));
    } }
  }
  function lotus(): Mesh {
    const petals: Mesh[] = [];
    for (let k = 0; k < 8; k++) { const petal = CreateSphere('forest-petal', { diameter: 1, segments: 5 }, scene); petal.scaling.set(.34, .16, .9); petal.position.set(0, .35, .5); petal.rotation.x = -.6; petal.bakeCurrentTransformIntoVertices(); petal.rotation.y = k * Math.PI / 4; petal.bakeCurrentTransformIntoVertices(); petals.push(petal); }
    const mesh = Mesh.MergeMeshes(petals, true)!; mesh.material = pale; return mesh;
  }

  // Tree houses along the bridges, on trunks behind them, and treetops below for the camera to look across.
  const house = props['tree-house']!;
  for (let s = (scenes.find(([, k]) => k === 'canopy')?.[0] ?? Infinity) + 10, i = 0; s < stage.length && sceneAt(s) === 'canopy'; s += 26, i++) {
    const at = stage.at(s), half = stage.laneHalf(s), out = 7 + hash(i) * 3, lift = -1 + hash(i + .2) * 5, p = stage.position(s, -(half + out), at.y + lift);
    if (!clear(p.x, p.z, 9, s)) continue;
    const down = at.y + lift - SPEED_SEA_Y + 4, post = drum(4.6, 7, down, bark, 14); add(s, place(post, s, -(half + out), lift - down / 2));
    add(s, place(drum(10, 8.4, .5, wood, 14), s, -(half + out), lift - .1), place(box(out - 3, .3, 2, wood), s, -(half + (out - 3) / 2), -.4));
    hazed.push(house.place(p.x, p.y + .15, p.z, 7 + hash(i + .6) * 2, at.heading - Math.PI / 2));
  }
  const tops = createNaturalFoliage(scene, 'speed-treetop', [{ center: [0, 0, 0], radius: [6, 3.4, 6], sprays: 90 }, { center: [4, -1, 2], radius: [4, 2.6, 4], sprays: 45 }, { center: [-4, -.6, -2], radius: [4, 2.8, 4], sprays: 45 }], 902), topLeaves = tops.material as StandardMaterial;
  topLeaves.diffuseColor.set(1.35, 1.75, 1); topLeaves.emissiveColor.set(.2, .36, .1); applyWind(topLeaves, 6, .1);
  const treetops: Place[] = [];
  for (let s = 0, i = 0; s < stage.length; s += 5, i++) {
    const kind = sceneAt(s);
    if (kind !== 'canopy' && kind !== 'crown') continue;
    // Beside the bough they stand up round it; side-on they are kept below the bridge, or well behind it.
    const side = i % 2 ? 1 : -1, open = clearing(s), at = stage.at(s), out = kind === 'crown' ? 6 + hash(i) * 26 : side > 0 ? 3 + hash(i) * 8 : 15 + hash(i) * 14, scale = .8 + hash(i + .4) * .9;
    const lift = kind === 'crown' && open < .02 ? -4 + hash(i + .8) * 5 : side > 0 ? -9 - hash(i + .8) * 7 : -5 + hash(i + .8) * 9, p = stage.position(s, side * (stage.laneHalf(s) + out + 4 * scale), at.y + lift);
    // Not where another part of the route runs through it.
    if (centre.some(c => Math.abs(c.s - s) > 30 && Math.hypot(c.x - p.x, c.z - p.z) < 14 && Math.abs(c.y - p.y) < 14)) continue;
    treetops.push([p.x, p.y, p.z, hash(i) * 6, scale, Math.floor(s / STRETCH)]);
  }
  scatter(kit, tops, treetops, true);

  // The greatest tree: a trunk as wide as the climb leaves room for, shelves of fungus carrying the climb, and its crown.
  const tower = circledTower(stage);
  if (tower) {
    const [from, to] = stage.circled!, top = stage.at(to).y, foot = SPEED_SEA_Y - 4, height = top - foot + 26;
    const great = trunkMesh(kit, 'speed-greatest-trunk', tower.half, height, bark, 40);
    // Straight up as far as the climb goes, so that its shelves reach it.
    const positions = great.getVerticesData('position')!;
    for (let i = 0; i < positions.length; i += 3) {
      const r = Math.hypot(positions[i], positions[i + 2]), up = positions[i + 1], y = up + foot, wall = y < stage.at(from).y - 6 ? r : y > top + 8 ? tower.half * .92 : tower.half;
      positions[i] *= wall / r; positions[i + 2] *= wall / r;
    }
    great.setVerticesData('position', positions); great.refreshBoundingInfo(); great.position.set(tower.x, foot, tower.z); great.isPickable = false; great.freezeWorldMatrix();
    kit.receivers.push(great); hazed.push(great);
    for (let s = from; s < to; s += 7) {
      if (!stage.roadAt(s)) continue;
      const half = stage.laneHalf(s), reach = tower.radius - half - tower.half + 2, k = hash(s);
      const shelf = drum(reach * 2.4, reach * 1.5, .9 + k * .5, k > .5 ? gill : wood, 16); add(s, place(shelf, s, -(half + reach * .45), -1.1 - k * .4));
      if (k > .72) { const p = stage.position(s, -(half + 1.2), stage.at(s).y + .05); hazed.push(trees['glow-mushrooms'].place(p.x, p.y, p.z, 1.3 + k, s)); }
    }
    const canopy = createNaturalFoliage(scene, 'speed-greatest-leaves', [[0, 0, 30], [26, -4, 20], [-24, -3, 22], [4, -6, 26], [-6, 8, 22]].map(([x, y, r], k) => ({ center: [x + (k === 3 ? 0 : 0), y, k === 3 ? 26 : k === 4 ? -24 : 0] as const, radius: [r, 9, r] as const, sprays: 260 })), 77);
    const crownLeaves = canopy.material as StandardMaterial; crownLeaves.diffuseColor.set(1.35, 1.75, 1); crownLeaves.emissiveColor.set(.2, .36, .1);
    canopy.position.set(tower.x, foot + height + 4, tower.z); canopy.freezeWorldMatrix(); hazed.push(canopy);
  }

  // Vines to ride, on stout stalks, with leaves along them.
  for (const { from, to } of stage.rails.filter(r => r.d === 0)) {
    const set = stage.rails.filter(r => r.from === from);
    for (let a = from; a < to; a += CHUNK) {
      const b = Math.min(to, a + CHUNK), made = [strip(vine, t => {
        for (const { d } of set) for (let s = a; s < b; s += 3) {
          const e = Math.min(b, s + 3);
          t.add(s, e, [d - .2, 0], [d + .2, 0], 0, 1); t.add(s, e, [d - .2, -.3], [d + .2, -.3], 0, -1);
          for (const side of [-1, 1]) t.add(s, e, [d + side * .2, 0], [d + side * .2, -.3], side, 0);
        }
      })];
      for (let s = a + 3; s < b; s += 6) for (const { d } of set) {
        const side = hash(s + d) > .5 ? 1 : -1, blade = CreateSphere('forest-blade', { diameter: 1, segments: 5 }, scene); blade.material = leaf; blade.scaling.set(1.3, .08, .6); blade.bakeCurrentTransformIntoVertices();
        made.push(place(blade, s, d + side * .75, -.2));
      }
      for (let s = Math.ceil((a - from - 25) / 30) * 30 + from + 25; s < b; s += 30) {
        made.push(place(box(9.4, .6, 1, wood), s, 0, -.65));
        const at = stage.at(s), down = Math.min(60, at.y - SPEED_SEA_Y + 3);
        if (!centre.some(p => Math.abs(p.s - s) > 60 && p.y < at.y && Math.hypot(p.x - at.x, p.z - at.z) < 16)) made.push(place(drum(1.5, 2.6, down, bark, 10), s, 0, -.9 - down / 2));
      }
      for (const mesh of merge(`speed-rails-${a}`, made)) { mesh.freezeWorldMatrix(); kit.casters.push({ s: (a + b) / 2, mesh }); hazed.push(mesh); }
    }
  }

  // Checkpoints: two leaning trunks and a bough over the way, with a lantern hung from it. The goal's is in flower.
  const tufts: Place[] = [];
  for (const s of [...stage.checkpoints.slice(1).map(c => c.s), stage.goal]) {
    const half = stage.laneHalf(s) + .9, goal = s === stage.goal, tall = goal ? 7 : 5.4, made: Mesh[] = [], open = stage.side(s);
    // Side-on, only the far trunk stands, with a bough curling out from it over the way.
    const across = (x: number) => open ? (x - half) / 2 : x;
    for (const side of open ? [-1] : [-1, 1]) {
      const post = drum(.7, 1.3, tall + .6, bark, 10); post.rotation.z = side * -.08; post.bakeCurrentTransformIntoVertices(); made.push(place(post, s, side * half, tall / 2));
      const top = stage.position(s, side * half * .94, stage.at(s).y + tall - .5); tufts.push([top.x, top.y, top.z, s, 1.1, Math.floor(s / STRETCH)]);
    }
    const bough = CreateTorus('forest-bough', { diameter: half * 2, thickness: .75, tessellation: 40 }, scene), points = bough.getVerticesData('position')!;
    // The upper half of a ring, flattened into an arch.
    for (let i = 0; i < points.length; i += 3) { const [x, y, z] = [points[i], points[i + 1], points[i + 2]]; points[i] = -across(x); points[i + 1] = Math.max(0, z) * .42; points[i + 2] = y; }
    bough.setVerticesData('position', points); const normals: number[] = []; VertexData.ComputeNormals(points, bough.getIndices()!, normals); bough.setVerticesData('normal', normals);
    bough.material = moss; made.push(place(bough, s, 0, tall - .2));
    const peak = tall - .2 + half * .42;
    for (let k = 0; k < (goal ? 13 : 7); k++) { const a = (k + 1) / (goal ? 14 : 8) * Math.PI, bloom = CreateSphere('forest-bloom', { diameter: goal ? .95 : .6, segments: 6 }, scene); bloom.material = k % 2 ? pale : goal ? bright : blush; made.push(place(bloom, s, across(Math.cos(a) * half), tall - .1 + Math.sin(a) * half * .42 + .35)); }
    made.push(place(box(.05, 1, .05, rope), s, across(0), peak - .7), place(drum(.7, .5, .9, lamp, 8), s, across(0), peak - 1.5), place(drum(.15, .9, .35, wood, 8), s, across(0), peak - .9));
    for (const mesh of merge(`speed-gate-${s}`, made)) { mesh.freezeWorldMatrix(); kit.casters.push({ s, mesh }); hazed.push(mesh); }
  }

  scatter(kit, bush('speed-gate-leaves', 29), tufts, true);

  // The way in is a ring of light, as in every dream, and the garden at the end lies round a great tree.
  const ring = CreateTorus('dream-portal', { diameter: 10, thickness: .45, tessellation: 48 }, scene); ring.material = lamp; ring.rotation.x = Math.PI / 2; ring.bakeCurrentTransformIntoVertices(); add(1, place(ring, 1, 0, 4.6));
  const end = stage.at(stage.length), ex = end.x + Math.sin(end.heading) * 17, ez = end.z + Math.cos(end.heading) * 17;
  const lawn = drum(46, 30, 7, moss, 24); lawn.position.set(ex, end.y - 3.6, ez); add(stage.length - 1, lawn);
  hazed.push(trees['great-tree'].place(ex, end.y - .3, ez, 30, end.heading + Math.PI));
  for (let k = 0; k < 9; k++) { const a = end.heading + Math.PI + (k - 4) * .5 + (k === 4 ? .28 : 0), r = 17 + hash(k) * 3; hazed.push(trees['glow-mushrooms'].place(ex + Math.sin(a) * r, end.y - .3, ez + Math.cos(a) * r, 2.6 + hash(k + .3) * 1.8, k)); }

  // Fireflies along the whole way, in three drifts that rise and sink out of step.
  for (let n = 0; n < 3; n++) {
    const fly = CreateSphere(`speed-firefly-${n}`, { diameter: .16, segments: 3 }, scene); fly.material = lamp;
    const places: Place[] = [];
    for (let s = n * 4; s < stage.length; s += 9) { const p = stage.position(s, (hash(s) - .5) * 30, stage.at(s).y + 1 + hash(s + .5) * 6); places.push([p.x, p.y, p.z, 0, .7 + hash(s + .2) * .9, Math.floor(s / STRETCH)]); }
    const before = new Set(scene.meshes); scatter(kit, fly, places, false);
    const drift = scene.meshes.filter(mesh => !before.has(mesh)); let clock = n * 2;
    for (const mesh of drift) mesh.unfreezeWorldMatrix();
    scene.onBeforeRenderObservable.add(() => { clock += scene.getEngine().getDeltaTime() / 1000; for (const mesh of drift) mesh.position.set(Math.sin(clock * .5 + n) * .6, Math.sin(clock * .8 + n * 2) * .7, Math.cos(clock * .4) * .6); });
  }

  for (const [key, meshes] of parts) for (const mesh of merge(`speed-forest-${key}`, meshes)) { mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s: key * CHUNK + CHUNK / 2, mesh }); hazed.push(mesh); }
  hideInHaze(scene, hazed, MIST);

  return stage.obstacles.map(o => { const mesh = createObstacle(o); place(mesh, o.s, o.d, 0); kit.casters.push({ s: o.s, mesh }); return mesh; });
  /** Bramble pillars and thorns, fallen logs, and curtains of blue flowers hung from a bough. */
  function createObstacle(o: Obstacle): Mesh {
    if (o.kind === 'pillar') { const model = props['bramble-pillar']!, tall = o.hi + .4, wide = o.half * 1.7 / (model.width * tall); return propObstacle(kit, 'speed-pillar', o.s, [{ model: model.place(0, 0, 0, tall, o.s, wide, wide), y: -.1 }]); }
    if (o.kind === 'spike') return propObstacle(kit, 'speed-spike', o.s, [{ model: props['bramble-spike']!.place(0, 0, 0, o.hi + .25, o.s), y: -.05 }]);
    if (o.kind === 'low') {
      const model = props['fallen-log']!, wide = o.half * 2 - .5, count = Math.max(1, Math.round(wide / (model.width * 1.2)));
      return propObstacle(kit, 'speed-low', o.s, Array.from({ length: count }, (_, k) => ({ model: model.place(0, 0, 0, 1.2, k % 2 ? Math.PI : 0, wide / count / (model.width * 1.2) * 1.02), x: (k - (count - 1) / 2) * wide / count, y: -.05 })));
    }
    const holder = new Mesh(`speed-${o.kind}`, scene);
    const wide = o.half * 2 - .4, made: Mesh[] = [], put = (mesh: Mesh, x: number, y: number, z = 0) => { mesh.position.set(x, y, z); made.push(mesh); }, beam = drum(.5, .6, wide + 1, bark, 9);
    beam.rotation.z = Math.PI / 2; put(beam, 0, o.hi + .1);
    for (const side of [-1, 1]) put(drum(.4, .6, o.hi + .5, bark, 9), side * (o.half - .1), (o.hi + .5) / 2);
    for (let k = 0, n = Math.round(wide / .42); k < n; k++) {
      // Strands of different lengths, none ending higher than a knight could think to run under.
      const x = (k + .5) / n * wide - wide / 2, foot = o.lo + .08 + hash(k * 1.7 + o.s) * .25, tall = o.hi - foot;
      put(box(.09, tall, .09, leaf), x, foot + tall / 2, (hash(k) - .5) * .3);
      for (let y = foot; y < o.hi - .2; y += .34) { const bloom = CreateSphere('forest-bloom', { diameter: .36 + hash(k + y) * .14, segments: 4 }, scene); bloom.material = blue; put(bloom, x + (hash(y + k) - .5) * .2, y, (hash(k) - .5) * .3); }
    }
    for (const mesh of merge(`speed-curtain-${o.s}`, made)) { mesh.parent = holder; kit.casters.push({ s: o.s, mesh }); }
    return holder;
  }
}
