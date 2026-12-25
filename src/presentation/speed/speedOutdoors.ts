import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Obstacle } from '../../domain/speed/speedStage';
import { rng } from '../../domain/math/rng';
import { createMasonry } from '../babylon/masonry';
import { createNaturalFoliage } from '../babylon/naturalFoliage';
import { grassMaterial, grassMesh, rockMesh } from '../babylon/scatter';
import { applyWind } from '../babylon/wind';
import { createDome } from '../palace/palaceArchitecture';
import { createBoats, createGulls, type Boat, type Flock } from '../city/seaLife';
import { SPEED_SEA_Y, type SpeedKit } from './speedKit';
import { GROUND_UNDER_ROAD, createSpeedGround, type GroundSample, type SpeedGround } from './speedGround';
import { merge } from './speedMerge';
import { cityPlace, createSkyline, type SceneryModels } from './speedScenery';

/** The country reaches this far past the route: inside the sky dome and the camera's far plane as speedScene sets them outdoors. */
const CHUNK = 80, TILE = 80, GRID = 5, COARSE = 40, FAR = 2000;
/** Scenery is drawn in stretches this long, so a stretch out of sight is not drawn at all. */
export const STRETCH = 250;

type Theme = 'meadow' | 'coast';
export type Place = readonly [x: number, y: number, z: number, yaw: number, scale: number, stretch?: number];

/**
 * Outside the city: a path laid on the meadow, or a boardwalk along the beach and cliffs, over ground built from
 * the route itself. Obstacles keep the city's colours (red is hit, blue is slid under) in country dress.
 */
export function dressOutdoors(kit: SpeedKit, models: SceneryModels, bright: PBRMaterial): Mesh[] {
  const { scene, stage, palace, centre } = kit, theme: Theme = stage.theme === 'coast' ? 'coast' : 'meadow';
  const city = cityPlace(centre), ground = createSpeedGround(stage, city);
  const wood = kit.paint(theme === 'coast' ? 'driftwood' : 'timber', theme === 'coast' ? '#a39580' : '#7a5a3c', .04);
  const red = kit.paint('red', '#c8321f', .35), blue = kit.paint('blue', '#2258d8', .45);
  createGround(kit, ground, theme);
  layRoads(kit, theme, bright, wood);
  raiseRails(kit, ground, wood);
  raiseGates(kit, theme, bright, wood);
  if (theme === 'meadow') dressMeadow(kit, ground); else dressCoast(kit, ground, wood);
  createSkyline(scene, palace, centre, models, SPEED_SEA_Y);
  createSeaLife(kit, ground);
  return stage.obstacles.map(o => { const mesh = createObstacle(kit, o, theme, { red, blue, wood }); kit.place(mesh, o.s, o.d, 0); kit.casters.push({ s: o.s, mesh }); return mesh; });
}

/** Grass, earth and rock, or sand, dune grass and cliff, by height and steepness. */
function groundColour(theme: Theme, at: GroundSample, x: number, z: number, up: number, out: number[]): void {
  const patch = (Math.sin(x * .09 + Math.sin(z * .034) * 2) * Math.cos(z * .067 - x * .02) + 1) / 2;
  const steep = Math.max(0, Math.min(1, (.86 - up) / .3)), mix = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  let c: readonly number[];
  if (theme === 'meadow') {
    c = mix([.36, .62, .32], [.46, .7, .28], Math.min(1, patch * 1.4));
    c = mix(c, [.64, .8, .32], Math.max(0, patch - .7) * 2.2);
    c = mix(c, [.72, .6, .42], Math.max(0, Math.min(1, (2.2 - at.edge) / 1.5)) * (at.road ? 1 : 0));
    c = mix(c, [.56, .5, .43], steep);
    c = mix(c, [.78, .73, .58], Math.max(0, Math.min(1, (SPEED_SEA_Y + 3 - at.height) / 3)));
  } else {
    const height = at.height - SPEED_SEA_Y;
    c = mix([.66, .72, .42], [.8, .78, .5], patch);
    c = mix(c, [.96, .88, .68], Math.max(0, Math.min(1, (9 - height) / 4)));
    c = mix(c, [.82, .73, .56], Math.max(0, Math.min(1, (2 - height) / 2)));
    c = mix(c, [.6, .58, .5], Math.max(0, Math.min(1, -height / 4)));
    c = mix(c, [.95, .87, .68], Math.max(0, Math.min(1, (2.4 - at.edge) / 1.4)) * (at.road ? 1 : 0));
    c = mix(c, [.55, .52, .48], steep);
  }
  out.push(c[0], c[1], c[2], 1);
}

/**
 * The ground in 80 m tiles near the route, at 5 m, and coarser out to the horizon. Tiles are grouped in blocks
 * of sixteen so that blocks out of sight are not drawn; each tile hangs a skirt over its open edges.
 */
function createGround(kit: SpeedKit, ground: SpeedGround, theme: Theme): void {
  const { scene, centre } = kit, at: GroundSample = { height: 0, edge: 0, road: false, sea: 0 };
  const material = new StandardMaterial(`speed-ground-${theme}`, scene);
  // Shade facing away from the sun keeps some light, as the IBL gives the city's stone.
  material.diffuseColor = new Color3(.66, .66, .66); material.emissiveColor = new Color3(.34, .34, .34); material.specularColor = Color3.Black(); material.backFaceCulling = false;
  const detail = new Texture('/textures/meadow-detail.png', scene);
  detail.gammaSpace = false;
  material.detailMap.texture = detail; material.detailMap.isEnabled = true; material.detailMap.diffuseBlendLevel = theme === 'coast' ? .45 : 1; material.detailMap.bumpLevel = 0;
  const xs = centre.map(p => p.x), zs = centre.map(p => p.z);
  const x0 = Math.floor((Math.min(...xs) - 300) / TILE) * TILE, z0 = Math.floor((Math.min(...zs) - 300) / TILE) * TILE;
  const across = Math.ceil((Math.max(...xs) + 300 - x0) / TILE), down = Math.ceil((Math.max(...zs) + 300 - z0) / TILE);
  const chosen = new Uint8Array(across * down);
  for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
    const cx = x0 + (i + .5) * TILE, cz = z0 + (j + .5) * TILE;
    chosen[i * down + j] = centre.some(p => Math.hypot(p.x - cx, p.z - cz) < 230) ? 1 : 0;
  }
  const isChosen = (i: number, j: number) => i >= 0 && j >= 0 && i < across && j < down && chosen[i * down + j] === 1;
  const build = (name: string, fill: (vertex: (x: number, z: number, drop?: number) => number, indices: number[]) => void) => {
    const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [], heights: number[] = [], samples: GroundSample[] = [];
    const vertex = (x: number, z: number, drop = 0) => {
      ground.sample(x, z, at);
      positions.push(x, at.height - drop, z); uvs.push(x / 8, z / 8); heights.push(at.height); samples.push({ ...at });
      return positions.length / 3 - 1;
    };
    fill(vertex, indices);
    if (!indices.length) return;
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    let upward = 0; for (let i = 1; i < normals.length; i += 3) upward += normals[i];
    if (upward < 0) for (let i = 0; i < normals.length; i++) normals[i] *= -1;
    samples.forEach((sample, i) => groundColour(theme, sample, positions[i * 3], positions[i * 3 + 2], Math.abs(normals[i * 3 + 1]), colors));
    const mesh = new Mesh(name, scene), data = new VertexData();
    Object.assign(data, { positions, normals, colors, uvs, indices }).applyToMesh(mesh);
    mesh.material = material; mesh.isPickable = false; mesh.freezeWorldMatrix();
    kit.receivers.push(mesh);
  };
  // Blocks of four by four tiles.
  const n = TILE / GRID;
  for (let bi = 0; bi < across; bi += 4) for (let bj = 0; bj < down; bj += 4) build(`speed-ground-${bi}-${bj}`, (vertex, indices) => {
    const shared = new Map<number, number>(), point = (gx: number, gz: number) => {
      const id = gx * 100000 + gz;
      let index = shared.get(id);
      if (index === undefined) { index = vertex(x0 + gx * GRID, z0 + gz * GRID); shared.set(id, index); }
      return index;
    };
    for (let i = bi; i < Math.min(across, bi + 4); i++) for (let j = bj; j < Math.min(down, bj + 4); j++) {
      if (!isChosen(i, j)) continue;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const gx = i * n + a, gz = j * n + b, p = point(gx, gz), q = point(gx + 1, gz), r = point(gx, gz + 1), s = point(gx + 1, gz + 1);
        indices.push(p, q, r, q, s, r);
      }
      // Skirts over the edges the fine ground does not continue past.
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (isChosen(i + di, j + dj)) continue;
        for (let k = 0; k < n; k++) {
          const ax = di === 1 ? (i + 1) * n : di === -1 ? i * n : i * n + k, az = dj === 1 ? (j + 1) * n : dj === -1 ? j * n : j * n + k;
          const bx = di === 0 ? ax + 1 : ax, bz = dj === 0 ? az + 1 : az, top = [point(ax, az), point(bx, bz)];
          const low = [vertex(x0 + ax * GRID, z0 + az * GRID, 6), vertex(x0 + bx * GRID, z0 + bz * GRID, 6)];
          indices.push(top[0], top[1], low[0], top[1], low[1], low[0]);
        }
      }
    }
  });
  // The country out to the horizon, coarser, left out under the fine ground.
  const cx0 = x0 - Math.ceil(FAR / TILE) * TILE, cz0 = z0 - Math.ceil(FAR / TILE) * TILE;
  const wide = Math.ceil((across * TILE + 2 * (x0 - cx0)) / COARSE), deep = Math.ceil((down * TILE + 2 * (z0 - cz0)) / COARSE);
  const band = 30;
  for (let bi = 0; bi < wide; bi += band) for (let bj = 0; bj < deep; bj += band) build(`speed-country-${bi}-${bj}`, (vertex, indices) => {
    const shared = new Map<number, number>(), point = (gx: number, gz: number) => {
      const id = gx * 100000 + gz;
      let index = shared.get(id);
      if (index === undefined) { index = vertex(cx0 + gx * COARSE, cz0 + gz * COARSE); shared.set(id, index); }
      return index;
    };
    for (let a = bi; a < Math.min(wide, bi + band); a++) for (let b = bj; b < Math.min(deep, bj + band); b++) {
      const ti = Math.floor((cx0 + a * COARSE - x0) / TILE), tj = Math.floor((cz0 + b * COARSE - z0) / TILE);
      if (isChosen(ti, tj)) continue;
      const p = point(a, b), q = point(a + 1, b), r = point(a, b + 1), s = point(a + 1, b + 1);
      indices.push(p, q, r, q, s, r);
    }
  });
}

/** A boardwalk's planks, laid across the way: 16 to a 3 m repeat, butted at staggered joints. */
export function planks(kit: SpeedKit): PBRMaterial {
  const size = 256, random = rng(5150), bytes = new Uint8Array(size * size * 4), rows = 16, tall = size / rows;
  const tones = Array.from({ length: rows * 2 }, () => .82 + random() * .3), joints = Array.from({ length: rows }, () => Math.floor(random() * size));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor(y / tall), v = y - row * tall, u = (x - joints[row] + size) % size, piece = u < size / 2 ? 0 : 1;
    const gap = v < 1.5 || Math.min(u, Math.abs(u - size / 2)) < 1.2;
    const grain = .92 + .08 * Math.sin(x * .21 + Math.sin(y * .7 + row) * 2.5) + .04 * Math.sin(x * 1.3 + row * 7);
    const tone = gap ? .32 : tones[row * 2 + piece] * grain;
    bytes.set([Math.min(255, 178 * tone), Math.min(255, 146 * tone), Math.min(255, 104 * tone), 255], (y * size + x) * 4);
  }
  const texture = RawTexture.CreateRGBATexture(bytes, size, size, kit.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE; texture.anisotropicFilteringLevel = 8;
  const material = new PBRMaterial('speed-boards', kit.scene);
  material.albedoTexture = texture; material.roughness = .8; material.metallic = 0; material.environmentIntensity = .3; material.metadata = { alongRoute: true };
  return material;
}

/** An earth path edged with low white stones, or a boardwalk on posts with a rope along each side. */
function layRoads(kit: SpeedKit, theme: Theme, bright: PBRMaterial, wood: PBRMaterial): void {
  const { stage, palace, strip, place, box } = kit, random = rng(stage.length);
  let surface: PBRMaterial;
  if (theme === 'meadow') {
    surface = createMasonry(kit.scene, 'rock'); surface.name = 'speed-earth'; surface.metadata = { alongRoute: true };
    surface.albedoColor = Color3.FromHexString('#c4a57a').toLinearSpace();
  } else surface = planks(kit);
  const verge = kit.paint('verge', theme === 'meadow' ? '#6f9c3e' : '#e8d6a8', .02), rut = kit.paint('rut', '#a88a62', 0), flag = kit.paint('flagstone', '#d9d3c4', .03);
  const rope = kit.paint('rope', '#c9ad7c', .05), under = GROUND_UNDER_ROAD[theme];
  stage.roads.forEach((road, index) => {
    const { half } = road;
    for (let from = road.from; from < road.to; from += CHUNK) {
      const end = Math.min(road.to, from + CHUNK), parts: Mesh[] = [], steps: [number, number][] = [];
      for (let s = from; s < end; s += 4) steps.push([s, Math.min(end, s + 4)]);
      parts.push(strip(surface, t => steps.forEach(([a, b]) => t.add(a, b, [-half, 0], [half, 0], 0, 1))));
      if (theme === 'meadow') {
        // Grass verges over the kerb down to the ground, two worn ruts and a low kerb of white stone.
        parts.push(strip(verge, t => steps.forEach(([a, b]) => { for (const side of [-1, 1]) t.add(a, b, [side * (half + .3), .16], [side * (half + 1.8), -under - .15], 0, 1); })));
        parts.push(strip(rut, t => steps.forEach(([a, b]) => { for (const side of [-1, 1]) t.add(a, b, [side * 1.55, .012], [side * 1.95, .012], 0, 1); })));
        parts.push(strip(palace.light, t => steps.forEach(([a, b]) => {
          for (const side of [-1, 1]) { t.add(a, b, [side * (half - .25), .18], [side * (half + .3), .18], 0, 1); t.add(a, b, [side * (half - .25), 0], [side * (half - .25), .18], -side, 0); }
        })));
        // Flat stones set in the earth, for the eye to read speed from.
        for (let s = Math.ceil(from / 6) * 6 + 3; s < end - 1; s += 6) {
          const d = (random() - .5) * (half - 2.5) * 1.6, w = .9 + random() * .7;
          const slab = place(box(w, .1, .6 + random() * .4, flag), s, d, .02); slab.rotation.y += (random() - .5) * .5; parts.push(slab);
        }
      } else {
        // Deck edges, beams under it and posts down to the sand; a rope on short posts along each side.
        parts.push(strip(wood, t => steps.forEach(([a, b]) => {
          for (const side of [-1, 1]) t.add(a, b, [side * half, 0], [side * half, -.32], side, 0);
          t.add(a, b, [-half, -.32], [half, -.32], 0, -1);
          for (const side of [-1, 1]) { t.add(a, b, [side * (half - .02), .84], [side * (half - .02), .9], side, 0); t.add(a, b, [side * (half - .02), .9], [side * (half - .14), .9], 0, 1); }
        })));
        parts.push(strip(rope, t => steps.forEach(([a, b]) => { for (const side of [-1, 1]) t.add(a, b, [side * (half - .08), .62], [side * (half - .08), .7], side, 0); })));
        for (let s = Math.ceil(from / 3) * 3 + 1.5; s < end - .5; s += 3) for (const side of [-1, 1]) {
          parts.push(place(box(.28, under + .2, .28, wood), s, side * (half - .3), -.32 - (under + .2) / 2));
          if (Math.round(s / 3) % 2 === 0) parts.push(place(box(.18, .95, .18, wood), s, side * (half - .08), .47));
        }
      }
      for (const edge of [road.from, road.to]) if (edge >= from && edge <= end) {
        const face = theme === 'meadow' ? surface : wood, inward = edge === road.from ? 1 : -1;
        parts.push(strip(face, t => t.add(edge, edge + inward * .01, [-half, 0], [half, 0], 0, 1)));
        parts.push(place(box(half * 2, 3, .4, theme === 'meadow' ? palace.aged : wood), edge + inward * .2, 0, -1.5));
        if (edge > 0 && edge < stage.length) parts.push(place(box(half * 2 - 1, .05, .7, bright), edge + inward * .5, 0, .01));
      }
      for (const mesh of merge(`speed-path-${index}-${from}`, parts)) { mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s: (from + end) / 2, mesh }); }
    }
  });
}

/** Gold rails, as in the city, carried on timber trestles from the ground or the seabed. */
function raiseRails(kit: SpeedKit, ground: SpeedGround, wood: PBRMaterial): void {
  const { stage, palace, strip, place, box } = kit;
  for (const { from, to } of stage.rails.filter(r => r.d === 0)) {
    const set = stage.rails.filter(r => r.from === from), parts = [strip(palace.gold, t => {
      for (const { d } of set) for (let s = from; s < to; s += 3) {
        const b = Math.min(to, s + 3);
        t.add(s, b, [d - .18, 0], [d + .18, 0], 0, 1); t.add(s, b, [d - .18, -.3], [d + .18, -.3], 0, -1);
        for (const side of [-1, 1]) t.add(s, b, [d + side * .18, 0], [d + side * .18, -.3], side, 0);
      }
    })];
    for (let s = from + 25; s < to; s += 30) {
      parts.push(place(box(10, .6, 1.1, wood), s, 0, -.65));
      const y = stage.at(s).y, p = stage.position(s, 0, 0), foot = Math.max(ground.height(p.x, p.z), SPEED_SEA_Y - 3), tall = y - .95 - foot;
      if (tall < 1) continue;
      for (const side of [-1, 1]) {
        const leg = place(box(.7, tall + 2, .7, wood), s, side * 3.2, -.95 - tall / 2 - 1); leg.rotation.z = side * .08; parts.push(leg);
      }
      for (let h = 6; h < tall - 2; h += 9) parts.push(place(box(7, .4, .5, wood), s, 0, -.95 - h));
    }
    for (const mesh of merge(`speed-rails-${from}`, parts)) { mesh.freezeWorldMatrix(); kit.casters.push({ s: (from + to) / 2, mesh }); }
  }
}

/** White stone posts and a lintel on the meadow, as the stone rings have; driftwood and bunting on the coast. */
function raiseGates(kit: SpeedKit, theme: Theme, bright: PBRMaterial, wood: PBRMaterial): void {
  const { stage, palace, place, box, column } = kit, flags = ['#c8321f', '#2258d8', '#ffb81c', '#f4efe2'].map((hex, i) => kit.paint(`bunting-${i}`, hex, .2));
  for (const s of [...stage.checkpoints.slice(1).map(c => c.s), stage.goal]) {
    const half = stage.laneHalf(s) + .6, goal = s === stage.goal, parts: Mesh[] = [], height = goal ? 7.5 : 5.8;
    if (theme === 'meadow') {
      for (const side of [-1, 1]) parts.push(place(column(height, .5, palace.light), s, side * half, 0));
      parts.push(place(box(half * 2 + 1.6, .8, 1.3, palace.light), s, 0, height + .4), place(box(1.1, 1.1, 1.4, goal ? bright : palace.gold), s, 0, height + 1.35));
    } else {
      for (const side of [-1, 1]) { const post = CreateCylinder('speed-gate-post', { height: height + .6, diameterTop: .45, diameterBottom: .62, tessellation: 9 }, kit.scene); post.material = wood; parts.push(place(post, s, side * half, (height + .6) / 2 - .3)); }
      parts.push(place(box(half * 2 + 1, .45, .5, wood), s, 0, height));
      for (let k = 0, n = Math.round(half * 1.6); k < n; k++) {
        const d = -half + (k + .5) * half * 2 / n, sag = .55 * (1 - (d / half) ** 2);
        const pennant = CreateCylinder('speed-bunting', { height: .04, diameterTop: 0, diameterBottom: .62, tessellation: 3 }, kit.scene);
        pennant.material = flags[k % flags.length]; pennant.rotation.set(Math.PI / 2, 0, Math.PI); pennant.bakeCurrentTransformIntoVertices();
        parts.push(place(pennant, s, d, height - .55 - sag));
      }
      if (goal) parts.push(place(box(2, 1.2, .7, bright), s, 0, height + .85));
    }
    for (const mesh of merge(`speed-gate-${s}`, parts)) { mesh.freezeWorldMatrix(); kit.casters.push({ s, mesh }); }
  }
}

/** The same hit and slide shapes as the city's, as standing stones, fallen logs and hung cloth, or driftwood. */
function createObstacle(kit: SpeedKit, o: Obstacle, theme: Theme, paint: { red: PBRMaterial; blue: PBRMaterial; wood: PBRMaterial }): Mesh {
  const { scene, box, palace } = kit, parts: Mesh[] = [];
  const add = (mesh: Mesh, x: number, y: number, z = 0) => { mesh.position.set(x, y, z); parts.push(mesh); return mesh; };
  const log = (length: number, diameter: number, material: PBRMaterial) => { const mesh = CreateCylinder('speed-log', { height: length, diameter, tessellation: 12 }, scene); mesh.material = material; mesh.rotation.z = Math.PI / 2; return mesh; };
  if (o.kind === 'pillar') {
    if (theme === 'meadow') {
      const stone = add(box(o.half * 1.25, o.hi + .3, o.half * .8, palace.aged), 0, (o.hi + .3) / 2 - .15); stone.rotation.z = .04;
      add(box(o.half * 1.3, .45, o.half * .85, paint.red), 0, o.hi * .62);
      add(box(o.half * .9, .3, o.half * .6, palace.aged), 0, o.hi + .2);
    } else {
      const post = CreateCylinder('speed-post', { height: o.hi + .4, diameterTop: o.half * 1.1, diameterBottom: o.half * 1.35, tessellation: 12 }, scene); post.material = paint.wood;
      add(post, 0, (o.hi + .4) / 2);
      for (const [y, material] of [[o.hi * .45, paint.red], [o.hi * .7, palace.light], [o.hi * .95, paint.red]] as const) {
        const band = CreateCylinder('speed-band', { height: .42, diameter: o.half * 1.32, tessellation: 12 }, scene); band.material = material; add(band, 0, y);
      }
    }
  } else if (o.kind === 'spike') {
    const spike = CreateCylinder('speed-spike', { height: o.hi, diameterTop: 0, diameterBottom: 1.8, tessellation: 6 }, scene); spike.material = paint.red; add(spike, 0, o.hi / 2);
  } else if (o.kind === 'low') {
    const width = o.half * 2 - .9;
    add(log(width, o.hi, paint.wood), 0, o.hi / 2);
    for (let k = 0, n = Math.max(2, Math.round(width / 3)); k < n; k++) { const band = log(.4, o.hi + .08, paint.red); add(band, (k - (n - 1) / 2) * width / n, o.hi / 2); }
    for (const side of [-1, 1]) add(log(.2, o.hi * .9, theme === 'meadow' ? palace.aged : paint.wood), side * width / 2, o.hi / 2);
  } else {
    const width = o.half * 2 - .9, middle = (o.lo + o.hi) / 2;
    // Cloth hung from a beam between two posts: a banner on the meadow, a sail on the coast.
    add(box(width - .3, o.hi - o.lo - .2, .12, paint.blue), 0, middle - .1);
    add(log(width + .6, .32, paint.wood), 0, o.hi + .05);
    for (const side of [-1, 1]) { const post = CreateCylinder('speed-post', { height: o.hi + .5, diameter: .4, tessellation: 9 }, scene); post.material = paint.wood; add(post, side * (o.half - .45), (o.hi + .5) / 2); }
    for (let k = 0, n = Math.max(2, Math.round(width / 2.6)); k < n; k++) add(box(.7, .7, .16, theme === 'meadow' ? palace.gold : palace.light), (k - (n - 1) / 2) * (width - 1) / n, middle);
  }
  const [mesh, ...rest] = merge(`speed-${o.kind}`, parts);
  for (const part of rest) part.parent = mesh;
  mesh.name = `speed-${o.kind}`;
  return mesh;
}

/** One mesh per stretch of route, each drawing a copy of `template` at every place, so stretches out of sight cost nothing. */
export function scatter(kit: SpeedKit, template: Mesh, places: readonly Place[], cast: boolean): void {
  const groups = new Map<number, Place[]>();
  for (const place of places) { const k = place[5] ?? 0; const list = groups.get(k); if (list) list.push(place); else groups.set(k, [place]); }
  const data = VertexData.ExtractFromMesh(template), size = new Vector3(), at = new Vector3(), turn = new Quaternion(), m = new Matrix();
  for (const [k, list] of groups) {
    const mesh = new Mesh(`${template.name}-${k}`, kit.scene), matrices = new Float32Array(list.length * 16);
    data.applyToMesh(mesh); mesh.material = template.material; mesh.isPickable = false;
    list.forEach(([x, y, z, yaw, scale], i) => {
      size.setAll(scale); at.set(x, y, z); Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, turn); Matrix.ComposeToRef(size, turn, at, m); m.copyToArray(matrices, i * 16);
    });
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true); mesh.thinInstanceRefreshBoundingInfo(); mesh.freezeWorldMatrix();
    kit.receivers.push(mesh);
    if (cast) kit.casters.push({ s: (k + .5) * STRETCH, mesh });
  }
  template.dispose();
}

/** Places along both sides of the route between `near` and `far` metres from its edge, kept on ground of `keep`. */
function along(kit: SpeedKit, ground: SpeedGround, seed: number, every: number, near: number, far: number, keep: (at: GroundSample) => boolean, scale: () => number): Place[] {
  const { stage } = kit, random = rng(seed), at: GroundSample = { height: 0, edge: 0, road: false, sea: 0 }, places: Place[] = [];
  for (let s = random() * every; s < stage.length + 60; s += every * (.5 + random())) {
    const side = random() < .5 ? -1 : 1, d = side * (stage.laneHalf(s) + near + random() * (far - near)), p = stage.position(s, d, 0);
    ground.sample(p.x, p.z, at);
    if (at.edge < near - 1 || !keep(at)) continue;
    places.push([p.x, at.height, p.z, random() * Math.PI * 2, scale(), Math.floor(s / STRETCH)]);
  }
  return places;
}

const lumps = (kit: SpeedKit, name: string, seed: number, low: Color3, high: Color3, count = 5): Mesh => {
  const random = rng(seed), parts: Mesh[] = [];
  for (let k = 0; k < count; k++) {
    const lump = CreateSphere('lump', { diameter: 1, segments: 6 }, kit.scene), s = .7 + random() * .45, a = random() * Math.PI * 2, d = k ? .45 : 0;
    lump.scaling.set(s, s * .8, s); lump.position.set(Math.cos(a) * d, .35 + random() * .2, Math.sin(a) * d); parts.push(lump);
  }
  const mesh = Mesh.MergeMeshes(parts, true)!, positions = mesh.getVerticesData('position')!, normals = mesh.getVerticesData('normal')!, colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) { const t = Math.max(0, Math.min(1, normals[i + 1] * .55 + positions[i + 1] * .45)); colors.push(low.r + (high.r - low.r) * t, low.g + (high.g - low.g) * t, low.b + (high.b - low.b) * t, 1); }
  mesh.setVerticesData('color', colors); mesh.name = name;
  const material = new StandardMaterial(`${name}-material`, kit.scene); material.diffuseColor = Color3.White(); material.specularColor = Color3.Black(); material.emissiveColor.setAll(.08);
  mesh.material = material;
  return mesh;
};

/** A sprig of five small flowers on stems, in two colours: a ring of petals round a yellow eye. */
export function flowers(kit: SpeedKit, name: string, a: string, b: string): Mesh {
  const random = rng(name.length * 97), positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  const stem = new Color3(.36, .6, .22), eye = new Color3(1, .82, .3);
  const vertex = (x: number, y: number, z: number, c: Color3) => { positions.push(x, y, z); normals.push(0, 1, 0); colors.push(c.r, c.g, c.b, 1); return positions.length / 3 - 1; };
  for (let k = 0; k < 5; k++) {
    const petal = Color3.FromHexString(k % 2 ? a : b), x = (random() - .5) * .5, z = (random() - .5) * .5, h = .2 + random() * .2, r = .06 + random() * .03;
    indices.push(vertex(x - .01, 0, z, stem), vertex(x + .01, 0, z, stem), vertex(x, h, z, stem));
    const middle = vertex(x, h + .005, z, eye);
    const ring = Array.from({ length: 10 }, (_, j) => { const turn = j / 10 * Math.PI * 2, reach = j % 2 ? .55 : 1; return vertex(x + Math.cos(turn) * r * reach, h, z + Math.sin(turn) * r * reach, petal); });
    for (let j = 0; j < 10; j++) indices.push(middle, ring[j], ring[(j + 1) % 10]);
  }
  const mesh = new Mesh(name, kit.scene);
  Object.assign(new VertexData(), { positions, normals, colors, indices }).applyToMesh(mesh);
  const material = new StandardMaterial(`${name}-material`, kit.scene); material.diffuseColor = Color3.White(); material.specularColor = Color3.Black(); material.emissiveColor.setAll(.16); material.backFaceCulling = false;
  mesh.material = material;
  return mesh;
}

/** Leafy trees near the route, round picture-book ones further off, grass, flowers, stones, stone rings and a watchtower. */
function dressMeadow(kit: SpeedKit, ground: SpeedGround): void {
  const { scene, stage, palace } = kit, dry = (at: GroundSample) => at.height > SPEED_SEA_Y + 1.5, gentle = (at: GroundSample) => dry(at) && at.road;
  const random = rng(9091);
  // Trees: a lighter crown than the region's, as thin instances.
  const crown = createNaturalFoliage(scene, 'speed-crown', [
    { center: [0, 4.5, 0], radius: [2.1, 2.2, 2], sprays: 60 }, { center: [1.2, 3.9, .5], radius: [1.4, 1.45, 1.4], sprays: 32 }, { center: [-1.1, 4, -.5], radius: [1.4, 1.7, 1.4], sprays: 32 },
  ], 923);
  const leaves = crown.material as StandardMaterial;
  leaves.diffuseColor.set(1.6, 1.75, 1.1); leaves.emissiveColor.set(.3, .46, .1); applyWind(leaves, 7, .13);
  const trunk = CreateCylinder('speed-trunk', { diameterBottom: .65, diameterTop: .17, height: 4.8, tessellation: 8 }, scene);
  trunk.position.y = 2.4; trunk.bakeCurrentTransformIntoVertices();
  const bark = new StandardMaterial('speed-bark', scene); bark.diffuseColor = Color3.FromHexString('#a07a52'); bark.emissiveColor.set(.12, .08, .05); bark.specularColor = Color3.Black(); trunk.material = bark;
  const near = along(kit, ground, 11, 26, 7, 40, gentle, () => 1.1 + random() * .7);
  scatter(kit, crown, near, true); scatter(kit, trunk, near, true);
  const round = lumps(kit, 'speed-round-tree', 5, new Color3(.18, .42, .2), new Color3(.52, .78, .3), 6);
  const roundTrunk = CreateCylinder('speed-round-trunk', { diameterBottom: .4, diameterTop: .2, height: 2.4, tessellation: 6 }, scene); roundTrunk.position.y = -.9; roundTrunk.bakeCurrentTransformIntoVertices(); roundTrunk.material = bark;
  // Round trees stand in groves further off, their crowns about 4 m up at scale 1.
  const groves: Place[] = [];
  for (const [x, , z, , , k] of along(kit, ground, 12, 70, 40, 160, dry, () => 1)) for (let n = 0; n < 5; n++) {
    const a = random() * Math.PI * 2, r = random() * 14, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, h = ground.height(px, pz), scale = 4.5 + random() * 3;
    if (h > SPEED_SEA_Y + 1.5) groves.push([px, h + .9 * scale, pz, random() * 6, scale, k]);
  }
  scatter(kit, round, groves, false); scatter(kit, roundTrunk, groves, false);
  // Grass and flowers along the verges, and drifts of flowers further out.
  const blades = grassMaterial(scene); blades.diffuseColor.set(1.12, 1.2, .86); blades.emissiveColor.set(.12, .16, .05); applyWind(blades, .43, .065);
  scatter(kit, grassMesh(scene, blades), along(kit, ground, 21, .45, 1.8, 24, gentle, () => 1.6 + random() * 1.4), false);
  scatter(kit, flowers(kit, 'speed-flowers-warm', '#fffdf4', '#ffd23f'), along(kit, ground, 22, 1.6, 2.2, 30, gentle, () => 1.4 + random()), false);
  scatter(kit, flowers(kit, 'speed-flowers-cool', '#ff79ae', '#5f9dff'), along(kit, ground, 23, 2, 2.2, 30, gentle, () => 1.4 + random()), false);
  const bushes = lumps(kit, 'speed-bush', 7, new Color3(.2, .45, .22), new Color3(.55, .8, .3));
  scatter(kit, bushes, along(kit, ground, 24, 9, 3, 26, gentle, () => .9 + random() * .9), true);
  const stone = rockMesh(scene); (stone.material as StandardMaterial).diffuseColor = new Color3(.82, .8, .74);
  stone.alwaysSelectAsActiveMesh = false;
  scatter(kit, stone, along(kit, ground, 25, 7, 3, 50, dry, () => .8 + random() * 3), true);
  // Rings of white standing stones, and a watchtower on the highest ground in sight.
  const rings: Mesh[] = [];
  for (const [x, y, z] of along(kit, ground, 31, 420, 45, 110, dry, () => 1)) {
    const radius = 8 + random() * 5, count = 9 + Math.floor(random() * 4);
    for (let k = 0; k < count; k++) {
      const a = k / count * Math.PI * 2, px = x + Math.cos(a) * radius, pz = z + Math.sin(a) * radius, h = ground.height(px, pz), tall = 3 + random() * 2.2;
      if (random() < .15) continue;
      const pillar = kit.column(tall, .45, palace.light); pillar.position.set(px, Math.min(h, y) - .3, pz); pillar.rotation.y = a; rings.push(pillar);
      if (k % 3 === 0 && random() < .6) { const lintel = kit.box(.9, .6, radius * .7, palace.light); lintel.position.set(px, Math.min(h, y) - .3 + tall + .3, pz); lintel.rotation.y = a + Math.PI / 2 - Math.PI / count; rings.push(lintel); }
    }
  }
  const end = stage.at(stage.length);
  let tower = { x: end.x + Math.sin(end.heading) * 90, z: end.z + Math.cos(end.heading) * 90, h: -Infinity };
  for (let k = 0; k < 24; k++) {
    const s = (k + .5) / 24 * stage.length, d = (k % 2 ? 1 : -1) * (130 + random() * 120), p = stage.position(s, d, 0), h = ground.height(p.x, p.z);
    if (h > tower.h) tower = { x: p.x, z: p.z, h };
  }
  const h = ground.height(tower.x, tower.z) - 1, add = (mesh: Mesh, y: number) => { mesh.position.set(tower.x, h + y, tower.z); rings.push(mesh); };
  add(kit.box(7, 18, 7, palace.aged), 9); add(kit.box(8.4, 1, 8.4, palace.light), 18.4);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const post = kit.box(.7, 4.5, .7, palace.aged); post.position.set(tower.x + dx * 3.6, h + 21.1, tower.z + dz * 3.6); rings.push(post); }
  const roof = CreateCylinder('speed-tower-roof', { diameterTop: 0, diameterBottom: 12.4, height: 5, tessellation: 4 }, scene); roof.material = kit.paint('roof', '#9b4a32', .05); roof.rotation.y = Math.PI / 4; add(roof, 25.8);
  for (const mesh of merge('speed-meadow-stones', rings)) mesh.freezeWorldMatrix();
}

/** Sea stacks and boulders, driftwood and dune grass, and a lighthouse on its rock at the end of the way. */
function dressCoast(kit: SpeedKit, ground: SpeedGround, wood: PBRMaterial): void {
  const { scene, stage, palace } = kit, random = rng(4242), sand = (at: GroundSample) => at.height > SPEED_SEA_Y + .3 && at.height < SPEED_SEA_Y + 6;
  const dune = (at: GroundSample) => at.height > SPEED_SEA_Y + 3 && at.road, wet = (at: GroundSample) => at.height < SPEED_SEA_Y - 3;
  const rock = createMasonry(scene, 'rock'); rock.albedoColor = Color3.FromHexString('#8d867c').toLinearSpace();
  // Stacks standing in the sea, and their foam.
  const stacks: Mesh[] = [];
  for (const [x, , z] of along(kit, ground, 41, 120, 40, 260, wet, () => 1)) {
    const size = 6 + random() * 10, tall = 14 + random() * 26;
    const stack = CreateCylinder('speed-stack', { diameterTop: size * .55, diameterBottom: size, height: tall + 20, tessellation: 7 }, scene);
    stack.material = rock; stack.position.set(x, SPEED_SEA_Y - 20 + (tall + 20) / 2, z); stack.rotation.set((random() - .5) * .12, random() * 6, (random() - .5) * .12); stacks.push(stack);
    const cap = CreateCylinder('speed-stack-cap', { diameterTop: size * .3, diameterBottom: size * .6, height: 3, tessellation: 7 }, scene);
    cap.material = rock; cap.position.set(x, SPEED_SEA_Y + tall + 1.4, z); cap.rotation.y = random() * 6; stacks.push(cap);
    kit.footings.push({ x, z, width: size, depth: size, turn: 0 });
  }
  for (const mesh of merge('speed-sea-stacks', stacks)) mesh.freezeWorldMatrix();
  const boulder = rockMesh(scene); (boulder.material as StandardMaterial).diffuseColor = new Color3(.62, .6, .56); boulder.alwaysSelectAsActiveMesh = false;
  scatter(kit, boulder, along(kit, ground, 42, 6, 3, 60, at => at.height > SPEED_SEA_Y - 2, () => 1 + random() * 5), true);
  const log = CreateCylinder('speed-driftwood', { height: 3.4, diameter: .32, tessellation: 7 }, scene); log.rotation.z = Math.PI / 2; log.position.y = .12; log.bakeCurrentTransformIntoVertices();
  log.material = wood;
  scatter(kit, log, along(kit, ground, 43, 14, 3, 50, sand, () => .7 + random() * .8), false);
  const blades = grassMaterial(scene); blades.diffuseColor.set(1.25, 1.2, .8); blades.emissiveColor.set(.16, .15, .06); applyWind(blades, .43, .08);
  scatter(kit, grassMesh(scene, blades), along(kit, ground, 44, .7, 1.8, 22, dune, () => 1.8 + random() * 1.6), false);
  scatter(kit, lumps(kit, 'speed-dune-bush', 8, new Color3(.38, .48, .26), new Color3(.7, .76, .44)), along(kit, ground, 45, 12, 3, 30, dune, () => .8 + random() * .8), true);
  // The lighthouse, on a rock of its own past the end of the way.
  const end = stage.at(stage.length), x = end.x + Math.sin(end.heading) * 95 - Math.cos(end.heading) * 30, z = end.z + Math.cos(end.heading) * 95 + Math.sin(end.heading) * 30, top = end.y + 3;
  const parts: Mesh[] = [], add = (mesh: Mesh, y: number) => { mesh.position.set(x, y, z); parts.push(mesh); };
  const base = CreateCylinder('speed-lighthouse-rock', { diameterTop: 24, diameterBottom: 40, height: top - SPEED_SEA_Y + 20, tessellation: 9 }, scene); base.material = rock; add(base, (top + SPEED_SEA_Y - 20) / 2);
  const white = palace.light, band = kit.paint('lighthouse-red', '#c23a2a', .1), lamp = kit.paint('lighthouse-lamp', '#fff1b8', 1.4);
  for (let k = 0; k < 6; k++) { const ring = CreateCylinder('speed-lighthouse', { diameterTop: 7.4 - (k + 1) * .5, diameterBottom: 7.4 - k * .5, height: 4.5, tessellation: 20 }, scene); ring.material = k % 2 ? band : white; add(ring, top + 2.25 + k * 4.5); }
  const deck = top + 27;
  add(Object.assign(CreateCylinder('speed-lighthouse', { diameter: 6.6, height: .5, tessellation: 20 }, scene), { material: white }), deck + .25);
  add(Object.assign(CreateCylinder('speed-lighthouse', { diameter: 3.6, height: 3, tessellation: 12 }, scene), { material: lamp }), deck + 2);
  const dome = createDome('speed-lighthouse', { radius: 2.3, height: 2.2, segments: 16 }, scene); dome.material = band; add(dome, deck + 3.5);
  for (const mesh of merge('speed-lighthouse', parts)) mesh.freezeWorldMatrix();
  kit.footings.push({ x, z, width: 34, depth: 34, turn: 0 });
}

/** Boats where the water is deep enough, and gulls over the route. */
function createSeaLife(kit: SpeedKit, ground: SpeedGround): void {
  const { scene, stage } = kit, boats: Boat[] = [], flocks: Flock[] = [];
  for (let s = 60, i = 0; s < stage.length; s += 110, i++) {
    const at = stage.at(s), d = (i % 2 ? -1 : 1) * (120 + i * 37 % 160), { x, z } = stage.position(s, d, 0);
    if (ground.height(x, z) < SPEED_SEA_Y - 6) boats.push([x, z, at.heading + i * 1.3, 1.6 + i % 3 * .3]);
    if (i % 3 === 1) { const p = stage.position(s, (i % 2 ? 1 : -1) * 16, at.y + 9); flocks.push([p.x, p.z, p.y, 14 + i % 4 * 3]); }
  }
  if (boats.length) createBoats(scene, boats, SPEED_SEA_Y);
  if (flocks.length) createGulls(scene, flocks, flocks.length * (stage.theme === 'coast' ? 4 : 2));
}
