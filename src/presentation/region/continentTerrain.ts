import type { Scene } from '@babylonjs/core/scene';
import { releaseVertexCaches } from '../babylon/vertexCaches';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { CITY_BOUNDS, SEA_Y } from '../../domain/city/cityPlan';
import { MEADOW_BOUNDS } from '../../domain/region/meadow';
import { LINE_CLEAR, lineDistance } from '../../domain/railway/islandLine';
import { onDesertCourse } from '../../domain/minigames/desertBike';
import { createGroundTileSteps } from './groundMesh';
import { finish, runFor, type Steps } from './spreadWork';
import { MEADOW_SHADE, coreDistance } from './groundPaint';
import { createLandLandmarks } from './landLandmarks';
import { createLandPlants, type LandPlant, type LandPlants } from './landPlants';
import { noise } from '../city/cityCliffs';
import { BUTTES } from '../../domain/continent/landmarks';
import {
  CONTINENT_BOUNDS, TOWNS, VOLCANO, continentHeight, landWeights, nearestRoad, type LandId,
} from '../../domain/continent/continent';

/** A piece of the continent's ground, built, drawn and made solid only near the player. */
interface Chunk {
  readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number;
  ground: Mesh | null; body: PhysicsAggregate | null;
  /** Its trees and boulders as drawn near by, and the light copies that stand in for them further off. */
  near: Mesh[]; far: Mesh[];
  /** Its ferns, flowers and pebbles, once somebody has come close enough to see them. */
  cover: Mesh[] | null;
}
const SPACING = 2.5;
/** Milliseconds a frame spent building: a share of the frame, so a slow machine still gets its land in good time. */
const BUDGET = { least: 3, most: 10, share: .15 } as const;
/** Metres from the player's ground position: drawn within DRAW, solid within SOLID. */
const DRAW = 900, KEEP = 1000, SOLID = 140, LOOSEN = 220;
/** Trees are drawn in full within CLOSE, and small plants within COVER. */
const CLOSE = 90, COVER = 55;

/** Out past the shallows the sea floor is never seen through the water: a chunk wholly that deep is not built. */
const DEEP = SEA_Y - 2.5;
function openSea(c: { minX: number; maxX: number; minZ: number; maxZ: number }): boolean {
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    if (continentHeight(c.minX + (c.maxX - c.minX) * i / 8, c.minZ + (c.maxZ - c.minZ) * j / 8) > DEEP) return false;
  }
  return true;
}

/** The land outside the core, tiled so no tile overlaps the city or the meadow. */
export function continentChunks(): Chunk[] {
  const b = CONTINENT_BOUNDS, chunks: Chunk[] = [];
  const tile = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const nx = Math.ceil((maxX - minX) / 160), nz = Math.ceil((maxZ - minZ) / 160);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) chunks.push({
      minX: minX + (maxX - minX) * i / nx, maxX: minX + (maxX - minX) * (i + 1) / nx,
      minZ: minZ + (maxZ - minZ) * j / nz, maxZ: minZ + (maxZ - minZ) * (j + 1) / nz, ground: null, body: null, near: [], far: [], cover: null,
    });
  };
  tile(CITY_BOUNDS.maxX, b.maxX, b.minZ, b.maxZ); // west of the city and the meadow
  tile(b.minX, CITY_BOUNDS.maxX, b.minZ, MEADOW_BOUNDS.minZ); // south of the meadow
  tile(b.minX, CITY_BOUNDS.maxX, CITY_BOUNDS.maxZ, b.maxZ); // north of the city
  return chunks.filter(c => !openSea(c));
}

function* buildGround(scene: Scene, chunk: Chunk, material: StandardMaterial): Steps<Mesh> {
  const ground = yield* createGroundTileSteps(scene, `continent-ground-${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`, chunk, SPACING, material);
  ground.freezeWorldMatrix();
  return ground;
}

/** Shades a plant may come in: most are its own colour, a few are not. */
const LEAF_TINTS: readonly Tint[] = [[1, 1, 1], [.92, 1.02, .9], [1.1, 1.05, .8], [.82, .96, 1], [1, 1, 1], [1.28, 1.08, .62], [.9, 1.04, .84], [1.06, 1.08, .92]];
type Tint = readonly [number, number, number];
/** The fairies' own: here and there a tree in blossom. */
const BLOSSOM: Tint = [2.05, .92, 2.3];
const PLAIN: Tint = [1, 1, 1];

/** The dice of a chunk, from a hash of its corner so nothing ever moves between visits. */
function dice(chunk: Chunk, salt: number): () => number {
  let seed = (Math.abs(Math.floor(chunk.minX * 73856093) ^ Math.floor(chunk.minZ * 19349663)) + salt) || 1;
  return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
}
/** Whether nothing may grow here: the roads, the towns, the bikes' course and the buttes. Trees keep off the railway as well. */
const kept = (x: number, z: number, road: number) => nearestRoad(x, z).distance < road || TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.radius + 6) || onDesertCourse(x, z, 1) || BUTTES.some(b => Math.hypot(x - b.x, z - b.z) < b.radius * 1.2);

/** Which land's plants a spot gets: where two lands meet, some of each. */
function landAt(x: number, z: number, roll: number): LandId {
  // Cubed, so that a land's plants stop soon after its ground does.
  const weights = Object.entries(landWeights(x, z)).map(([id, w]) => [id as LandId, w ** 3] as const);
  let left = roll * weights.reduce((sum, [, w]) => sum + w, 0), id: LandId = 'forest';
  for (const [land, w] of weights) { id = land; if ((left -= w) < 0) break; }
  return id;
}

class Beds {
  private readonly placed = new Map<LandPlant | Mesh, { matrices: number[]; tints: number[] }>();
  constructor(private readonly random: () => number) {}
  plant(kind: LandPlant | Mesh, x: number, y: number, z: number, scale: number, tint: Tint = PLAIN, tall = 1): void {
    const m = Matrix.Compose(new Vector3(scale, scale * tall, scale), Quaternion.RotationAxis(Vector3.Up(), this.random() * Math.PI * 2), new Vector3(x, y, z));
    let list = this.placed.get(kind); if (!list) this.placed.set(kind, list = { matrices: [], tints: [] });
    m.copyToArray(list.matrices, list.matrices.length); list.tints.push(...tint, 1);
  }
  /** The beds as thin instances, a kind at a time. */
  *raise(name: string): Steps<{ near: Mesh[]; far: Mesh[] }> {
    const near: Mesh[] = [], far: Mesh[] = [];
    for (const [kind, { matrices, tints }] of this.placed) {
      yield;
      const at = new Float32Array(matrices), tint = new Float32Array(tints);
      const lay = (source: Mesh) => {
        const copy = source.clone(`${source.name}-${name}`, null, true)!;
        // Thin instance buffers live on the geometry: each chunk needs its own, or the last chunk's plants show everywhere.
        copy.makeGeometryUnique();
        copy.isVisible = true; copy.thinInstanceSetBuffer('matrix', at, 16, true); copy.thinInstanceSetBuffer('color', tint, 4, true);
        copy.isPickable = false; copy.alwaysSelectAsActiveMesh = false; copy.thinInstanceRefreshBoundingInfo(false);
        releaseVertexCaches([copy]); copy.setEnabled(false); return copy;
      };
      if (kind instanceof Mesh) near.push(lay(kind)); else { near.push(lay(kind.near)); far.push(lay(kind.far)); }
    }
    return { near, far };
  }
}

/** Trees and boulders for a chunk, thicker in some places than in others. */
function* dress(chunk: Chunk, plants: LandPlants): Steps {
  const random = dice(chunk, 0), beds = new Beds(random), area = (chunk.maxX - chunk.minX) * (chunk.maxZ - chunk.minZ);
  for (let n = 0; n < area / 45; n++) {
    if (n % 32 === 0) yield;
    const x = chunk.minX + random() * (chunk.maxX - chunk.minX), z = chunk.minZ + random() * (chunk.maxZ - chunk.minZ);
    if (kept(x, z, 6)) continue;
    const y = continentHeight(x, z), land = landAt(x, z, random()), roll = random(), size = .75 + random() * .6, tint = LEAF_TINTS[Math.floor(random() * LEAF_TINTS.length)];
    if (y < 2.5 || lineDistance(x, z) < LINE_CLEAR) continue; // the sea and its sand; the railway
    const thick = noise(x * .022, 12, z * .022);
    // By the meadow and the city the ground is still their grass: their trees, not the desert's or the ice's.
    if (land !== 'forest' && random() > coreDistance(x, z) / 120) { if (roll < .1) beds.plant(plants.broadleaf, x, y, z, size, tint); else if (roll < .12) beds.plant(plants.stone, x, y, z, size); continue; }
    if (land === 'forest') {
      if (roll < .3 + thick * .75) { if (random() < .18 + (noise(x * .012, 30, z * .012) - .4) * 1.6) beds.plant(plants.pine, x, y, z, size * 1.1, tint, .9 + random() * .35); else beds.plant(plants.broadleaf, x, y, z, size, random() < .035 ? BLOSSOM : tint, .9 + random() * .3); }
      else if (roll > .975) beds.plant(plants.stone, x, y, z, size * 1.2);
    } else if (land === 'desert') { if (roll < .012 + thick * .03) beds.plant(plants.cactus, x, y, z, size, PLAIN, .8 + random() * .5); else if (roll > .982) beds.plant(plants.sandstone, x, y, z, size * (random() < .2 ? 2.6 : 1.4)); }
    else if (land === 'volcano') { if (roll < .004 + Math.max(0, thick - .5) * .16) beds.plant(plants.basalt, x, y, z, size * (.8 + thick), PLAIN, .6 + random() * .9); else if (roll > .985) beds.plant(plants.stone, x, y, z, size * 1.3, [.5, .42, .45]); }
    else { if (thick > .5 && roll < (thick - .5) * 1.7) beds.plant(plants.snowPine, x, y, z, size * 1.15, PLAIN, .9 + random() * .4); else if (roll > .985) beds.plant(plants.crystals, x, y, z, size * 1.2); else if (roll > .965) beds.plant(plants.snowrock, x, y, z, size * 1.3); }
  }
  const { near, far } = yield* beds.raise(`${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`);
  chunk.near = near; chunk.far = far;
}

/** What grows between them, seen only from close by: in clumps, as wild things do. */
function* undergrow(chunk: Chunk, { small }: LandPlants): Steps {
  const random = dice(chunk, 977), beds = new Beds(random), area = (chunk.maxX - chunk.minX) * (chunk.maxZ - chunk.minZ);
  for (let n = 0; n < area / 60; n++) {
    if (n % 8 === 0) yield;
    const cx = chunk.minX + random() * (chunk.maxX - chunk.minX), cz = chunk.minZ + random() * (chunk.maxZ - chunk.minZ), land = landAt(cx, cz, random()), roll = random(), count = 2 + Math.floor(random() * 6), out = random() > coreDistance(cx, cz) / 60;
    const kind = land === 'forest' ? roll < .5 ? small.fern : roll < .78 ? small.bells : roll < .86 ? small.toadstools : null
      : land === 'desert' ? roll < .3 ? small.straw : roll < .42 ? small.gravel : null
      : land === 'volcano' ? roll < .34 ? small.silver : roll < .52 ? small.cinders : null
      : roll < .3 ? small.frost : null;
    if (!kind || out || kept(cx, cz, 5)) continue;
    for (let k = 0; k < count; k++) {
      const a = random() * Math.PI * 2, d = Math.sqrt(random()) * 3.2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = continentHeight(x, z), size = .7 + random() * .7;
      if (y > 2.6 && nearestRoad(x, z).distance > 3.6) beds.plant(kind, x, y - .02, z, size);
    }
  }
  chunk.cover = (yield* beds.raise(`${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`)).near;
}

/** The volcano's lava lake: a flat, unlit glow that reads from afar. */
function createLavaLake(scene: Scene): void {
  const lava = CreateDisc('continent-lava', { radius: VOLCANO.crater * .7, tessellation: 32 }, scene), hot = new StandardMaterial('continent-lava', scene);
  hot.disableLighting = true; hot.emissiveColor = new Color3(1, .42, .12); lava.material = hot; lava.rotation.x = Math.PI / 2;
  lava.position.set(VOLCANO.x, continentHeight(VOLCANO.x, VOLCANO.z) + 2, VOLCANO.z); lava.isPickable = false;
}

export interface ContinentTerrain {
  /** Builds, shows and makes solid the ground near this point; hides what is far. Call every frame. */
  update(x: number, z: number): void;
  readonly chunkCount: number;
  /** Draws every chunk and keeps it shown, for baking the map from above. */
  revealAll(): void;
}

export function createContinentTerrain(scene: Scene, start: { x: number; z: number }): ContinentTerrain {
  const material = new StandardMaterial('continent-ground', scene);
  material.diffuseColor = new Color3(.7, .7, .7); material.ambientColor = material.diffuseColor; material.specularColor = Color3.Black(); material.emissiveColor = MEADOW_SHADE;
  const detail = new Texture('/textures/meadow-detail.png', scene);
  detail.gammaSpace = false;
  material.detailMap.texture = detail; material.detailMap.isEnabled = true; material.detailMap.diffuseBlendLevel = 1.1; material.detailMap.bumpLevel = 0;
  const plants = createLandPlants(scene), chunks = continentChunks();
  createLavaLake(scene); createLandLandmarks(scene);
  const distance = (c: Chunk, x: number, z: number) => Math.hypot(Math.max(c.minX - x, 0, x - c.maxX), Math.max(c.minZ - z, 0, z - c.maxZ));
  /** Shows a chunk that is `d` metres off, or hides it when that is too far. */
  const show = (chunk: Chunk, d: number) => {
    const on = d < KEEP, close = d < CLOSE, set = (meshes: readonly Mesh[], to: boolean) => { for (const m of meshes) if (m.isEnabled() !== to) m.setEnabled(to); };
    chunk.ground?.setEnabled(on); set(chunk.near, close); set(chunk.far, on && !close); if (chunk.cover) set(chunk.cover, d < COVER);
  };
  function* steps(chunk: Chunk): Steps { chunk.ground = yield* buildGround(scene, chunk, material); releaseVertexCaches([chunk.ground]); yield* dress(chunk, plants); }
  // The chunk being built a little each frame.
  let job: { readonly chunk: Chunk; readonly steps: Steps } | null = null;
  const build = (chunk: Chunk) => { if (job?.chunk === chunk) { finish(job.steps); job = null; } else finish(steps(chunk)); };
  // Solid ground under the player from the first frame, wherever they arrive.
  for (const chunk of chunks) if (distance(chunk, start.x, start.z) < SOLID) { build(chunk); chunk.body = new PhysicsAggregate(chunk.ground!, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene); }
  let since = 4, revealed = false;
  scene.onDisposeObservable.add(() => { for (const c of chunks) c.body?.dispose(); });
  return {
    chunkCount: chunks.length,
    update(x, z) {
      since += 1;
      for (const chunk of chunks) {
        const d = distance(chunk, x, z);
        // Collision first: never let the player outrun the ground.
        if (d < SOLID && !chunk.body) { if (!chunk.ground) build(chunk); chunk.body = new PhysicsAggregate(chunk.ground!, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene); show(chunk, d); }
        else if (d > LOOSEN && chunk.body) { chunk.body.dispose(); chunk.body = null; }
      }
      if (since >= 4) { since = 0; for (const chunk of chunks) if (chunk.ground) show(chunk, revealed ? CLOSE : distance(chunk, x, z)); }
      // The rest is built nearest first, a few milliseconds a frame, so no frame waits for a whole chunk.
      if (!job) {
        let next: Chunk | null = null, nearest = DRAW;
        for (const chunk of chunks) { const d = distance(chunk, x, z); if (!chunk.ground && d < nearest) { next = chunk; nearest = d; } }
        // Once there is ground all round, the small plants underfoot come before the land further off.
        const bare = nearest > SOLID ? chunks.find(c => c.ground && !c.cover && distance(c, x, z) < COVER) : undefined;
        if (bare) job = { chunk: bare, steps: undergrow(bare, plants) };
        else if (next) job = { chunk: next, steps: steps(next) };
      }
      if (job && runFor(job.steps, Math.max(BUDGET.least, Math.min(BUDGET.most, scene.getEngine().getDeltaTime() * BUDGET.share)))) job = null;
    },
    revealAll() { revealed = true; if (job) { finish(job.steps); job = null; } for (const chunk of chunks) { if (!chunk.ground) build(chunk); show(chunk, CLOSE); } },
  };
}
