import type { Scene } from '@babylonjs/core/scene';
import { releaseVertexCaches } from '../babylon/vertexCaches';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { CITY_BOUNDS, SEA_Y } from '../../domain/city/cityPlan';
import { MEADOW_BOUNDS } from '../../domain/region/meadow';
import { onDesertCourse } from '../../domain/minigames/desertBike';
import {
  CONTINENT_BOUNDS, TOWNS, VOLCANO, continentHeight, landWeights, nearestRoad, type LandId,
} from '../../domain/continent/continent';

/** A piece of the continent's ground, built, drawn and made solid only near the player. */
interface Chunk {
  readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number;
  ground: Mesh | null; dressing: Mesh[]; body: PhysicsAggregate | null;
}
const SPACING = 2.5;
/** Metres from the player's ground position: drawn within DRAW, solid within SOLID. */
const DRAW = 900, KEEP = 1000, SOLID = 140, LOOSEN = 220;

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
      minZ: minZ + (maxZ - minZ) * j / nz, maxZ: minZ + (maxZ - minZ) * (j + 1) / nz, ground: null, dressing: [], body: null,
    });
  };
  tile(CITY_BOUNDS.maxX, b.maxX, b.minZ, b.maxZ); // west of the city and the meadow
  tile(b.minX, CITY_BOUNDS.maxX, b.minZ, MEADOW_BOUNDS.minZ); // south of the meadow
  tile(b.minX, CITY_BOUNDS.maxX, CITY_BOUNDS.maxZ, b.maxZ); // north of the city
  return chunks.filter(c => !openSea(c));
}

const PALETTE: Record<LandId, { low: Color3; high: Color3 }> = {
  forest: { low: new Color3(.2, .42, .22), high: new Color3(.34, .56, .26) },
  desert: { low: new Color3(.9, .74, .5), high: new Color3(.98, .88, .64) },
  volcano: { low: new Color3(.3, .26, .24), high: new Color3(.44, .38, .35) },
  ice: { low: new Color3(.5, .6, .73), high: new Color3(.74, .8, .87) },
};
const ROCK = new Color3(.55, .54, .52), SNOW = new Color3(.96, .97, 1), ROAD = new Color3(.7, .58, .42), PAVING = new Color3(.8, .77, .7);
const SAND = new Color3(.86, .8, .62), SHINGLE = new Color3(.74, .77, .8), MEADOW_GRASS = new Color3(.42, .69, .28), EMBER = new Color3(.62, .22, .12), ASH = new Color3(.24, .21, .2);
const ramp = (value: number) => Math.max(0, Math.min(1, value));

function groundColor(x: number, z: number, y: number): Color3 {
  const weights = landWeights(x, z), stripe = .5 + (Math.sin(x * .031 + Math.sin(z * .019) * 1.7) + Math.sin(z * .027 - x * .013 + 1.3) * .8) / 3.6;
  let color = new Color3(0, 0, 0);
  for (const id of Object.keys(weights) as LandId[]) color = color.add(Color3.Lerp(PALETTE[id].low, PALETTE[id].high, stripe).scale(weights[id]));
  // Bare rock high up, snow on the tops except the volcano's warm ash cone; the crater glows.
  color = Color3.Lerp(color, ROCK, ramp((y - 45) / 30) * (1 - weights.ice * .7) * (1 - weights.volcano));
  color = Color3.Lerp(color, ASH, ramp((y - 45) / 40) * weights.volcano);
  color = Color3.Lerp(color, SNOW, ramp((y - 95) / 25) * (1 - weights.volcano));
  const crater = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  color = Color3.Lerp(color, EMBER, ramp((VOLCANO.crater * 1.3 - crater) / 12));
  // Grass where the land meets the meadow and the city's hills.
  const core = Math.hypot(x - Math.min(x, CITY_BOUNDS.maxX), z - Math.max(MEADOW_BOUNDS.minZ, Math.min(CITY_BOUNDS.maxZ, z)));
  color = Color3.Lerp(color, MEADOW_GRASS, 1 - ramp(core / 90));
  // A beach wherever the land runs down to the sea, as on the meadow's: black sand under the volcano, pale
  // shingle in the ice.
  const beach = Color3.Lerp(Color3.Lerp(SAND, ASH, weights.volcano), SHINGLE, weights.ice);
  color = Color3.Lerp(color, beach, ramp((2.5 - y) / 2));
  const road = nearestRoad(x, z).distance;
  color = Color3.Lerp(color, ROAD, ramp((3.6 - road) / .8));
  for (const t of TOWNS) color = Color3.Lerp(color, PAVING, ramp((t.radius * .92 - Math.hypot(x - t.x, z - t.z)) / 4));
  return color;
}

function buildGround(scene: Scene, chunk: Chunk, material: StandardMaterial): Mesh {
  const width = chunk.maxX - chunk.minX, depth = chunk.maxZ - chunk.minZ;
  const ground = CreateGround(`continent-ground-${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`, {
    width, height: depth, subdivisionsX: Math.ceil(width / SPACING), subdivisionsY: Math.ceil(depth / SPACING), updatable: false,
  }, scene);
  const positions = ground.getVerticesData(VertexBuffer.PositionKind)!, colors: number[] = [];
  const cx = (chunk.minX + chunk.maxX) / 2, cz = (chunk.minZ + chunk.maxZ) / 2;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] += cx, z = positions[i + 2] += cz, y = positions[i + 1] = continentHeight(x, z);
    const color = groundColor(x, z, y); colors.push(color.r, color.g, color.b, 1);
  }
  ground.setVerticesData(VertexBuffer.PositionKind, positions, false);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, ground.getIndices()!, normals);
  if (normals.filter((_, i) => i % 3 === 1).reduce((sum, n) => sum + n, 0) < 0) for (let i = 0; i < normals.length; i++) normals[i] *= -1;
  ground.setVerticesData(VertexBuffer.NormalKind, normals, false);
  ground.setVerticesData(VertexBuffer.ColorKind, colors, false);
  ground.useVertexColors = true; ground.material = material; ground.isPickable = false;
  ground.refreshBoundingInfo(); ground.freezeWorldMatrix();
  return ground;
}

/** One shape per kind of plant or stone, scattered as thin instances. */
function createProps(scene: Scene) {
  const paint = (name: string, hex: string, glow = 0) => {
    const m = new StandardMaterial(`continent-${name}`, scene), c = Color3.FromHexString(hex);
    m.diffuseColor = c; m.ambientColor = c; m.specularColor = Color3.Black(); m.emissiveColor = c.scale(glow); return m;
  };
  const shape = (name: string, parts: Mesh[]) => { const mesh = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!; mesh.name = `continent-${name}`; mesh.isVisible = false; mesh.isPickable = false; return mesh; };
  const pine = () => {
    const trunk = CreateCylinder('t', { height: 3, diameterTop: .35, diameterBottom: .5, tessellation: 6 }, scene); trunk.position.y = 1.5; trunk.material = paint('bark', '#6b4a2f');
    const crown = CreateCylinder('c', { height: 7, diameterTop: 0, diameterBottom: 4.2, tessellation: 7 }, scene); crown.position.y = 6; crown.material = paint('needles', '#2e6a35');
    return shape('pine', [trunk, crown]);
  };
  const broadleaf = () => {
    const trunk = CreateCylinder('t', { height: 3.4, diameterTop: .4, diameterBottom: .6, tessellation: 6 }, scene); trunk.position.y = 1.7; trunk.material = paint('bark2', '#7a5634');
    const crown = CreateSphere('c', { diameter: 5, segments: 5 }, scene); crown.position.y = 5; crown.scaling.y = .85; crown.material = paint('leaves', '#4f8f3a');
    return shape('broadleaf', [trunk, crown]);
  };
  const cactus = () => {
    const stem = CreateCylinder('s', { height: 3.6, diameter: .7, tessellation: 7 }, scene); stem.position.y = 1.8;
    const arm = CreateCylinder('a', { height: 1.6, diameter: .45, tessellation: 6 }, scene); arm.position.set(.55, 2.1, 0);
    for (const m of [stem, arm]) m.material = paint('cactus', '#5f8f4a');
    return shape('cactus', [stem, arm]);
  };
  const rock = (name: string, hex: string, glow = 0) => {
    const stone = CreateSphere('r', { diameter: 2, segments: 3 }, scene); stone.scaling.set(1.2, .7, 1); stone.position.y = .3; stone.material = paint(name, hex, glow);
    return shape(name, [stone]);
  };
  const spike = () => {
    const ice = CreateCylinder('i', { height: 4, diameterTop: 0, diameterBottom: 1.4, tessellation: 5 }, scene); ice.position.y = 2; ice.material = paint('ice', '#a9d4f0', .25);
    return shape('ice-spike', [ice]);
  };
  return { pine: pine(), broadleaf: broadleaf(), cactus: cactus(), stone: rock('stone', '#9a8e7c'), basalt: rock('basalt', '#3a3330'), spike: spike(), snowrock: rock('snowrock', '#e6edf3') };
}
type Props = ReturnType<typeof createProps>;

/** Plants and stones for a chunk, from a hash of its corner so they never move between visits. */
function dress(chunk: Chunk, props: Props): Mesh[] {
  let seed = Math.abs(Math.floor(chunk.minX * 73856093) ^ Math.floor(chunk.minZ * 19349663)) || 1;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const placed = new Map<Mesh, number[]>();
  const put = (mesh: Mesh, x: number, y: number, z: number, scale: number) => {
    const m = Matrix.Compose(new Vector3(scale, scale, scale), Quaternion.RotationAxis(Vector3.Up(), random() * Math.PI * 2), new Vector3(x, y, z));
    let list = placed.get(mesh); if (!list) placed.set(mesh, list = []);
    m.copyToArray(list, list.length);
  };
  const area = (chunk.maxX - chunk.minX) * (chunk.maxZ - chunk.minZ);
  for (let n = 0; n < area / 45; n++) {
    const x = chunk.minX + random() * (chunk.maxX - chunk.minX), z = chunk.minZ + random() * (chunk.maxZ - chunk.minZ);
    if (nearestRoad(x, z).distance < 6 || TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.radius + 6) || onDesertCourse(x, z, 1)) continue;
    const y = continentHeight(x, z), w = landWeights(x, z), roll = random(), size = .75 + random() * .6;
    if (y < 2.5) continue; // the sea and its sand
    if (y > 75 && w.volcano < .5) { if (roll < .025) put(props.snowrock, x, y, z, size * 1.5); continue; }
    if (w.forest > .55) { if (roll < .7) put(roll < .3 ? props.pine : props.broadleaf, x, y, z, size); else if (roll < .73) put(props.stone, x, y, z, size); }
    else if (w.desert > .55) { if (roll < .025) put(props.cactus, x, y, z, size); else if (roll < .04) put(props.stone, x, y, z, size * 1.4); }
    else if (w.volcano > .55) { if (roll < .07) put(props.basalt, x, y, z, size * 1.6); }
    else if (w.ice > .55) { if (roll < .035) put(props.spike, x, y, z, size); else if (roll < .055) put(props.snowrock, x, y, z, size); }
  }
  const meshes: Mesh[] = [];
  for (const [source, list] of placed) {
    const copy = source.clone(`${source.name}-${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`, null, true)!;
    // Thin instance buffers live on the geometry: each chunk needs its own, or the last chunk's plants show everywhere.
    copy.makeGeometryUnique();
    copy.isVisible = true; copy.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true);
    copy.isPickable = false; copy.alwaysSelectAsActiveMesh = false; copy.thinInstanceRefreshBoundingInfo(false);
    meshes.push(copy);
  }
  return meshes;
}

/** The volcano's lava lake and the icefield's frozen lake: flat, unlit glows that read from afar. */
function createLakes(scene: Scene): void {
  const lava = CreateDisc('continent-lava', { radius: VOLCANO.crater * .7, tessellation: 32 }, scene), hot = new StandardMaterial('continent-lava', scene);
  hot.disableLighting = true; hot.emissiveColor = new Color3(1, .42, .12); lava.material = hot; lava.rotation.x = Math.PI / 2;
  lava.position.set(VOLCANO.x, continentHeight(VOLCANO.x, VOLCANO.z) + 2, VOLCANO.z); lava.isPickable = false;
  const lake = CreateDisc('continent-frozen-lake', { radius: 48, tessellation: 40 }, scene), ice = new StandardMaterial('continent-frozen-lake', scene);
  ice.diffuseColor = new Color3(.72, .88, .98); ice.specularColor = new Color3(.6, .7, .8); ice.alpha = .92; lake.material = ice; lake.rotation.x = Math.PI / 2;
  lake.position.set(280, continentHeight(280, 560) + .25, 560); lake.isPickable = false;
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
  material.diffuseColor = new Color3(.7, .7, .7); material.ambientColor = material.diffuseColor; material.specularColor = Color3.Black();
  const detail = new Texture('/textures/meadow-detail.png', scene);
  detail.gammaSpace = false; detail.uScale = 20; detail.vScale = 20;
  material.detailMap.texture = detail; material.detailMap.isEnabled = true; material.detailMap.diffuseBlendLevel = 1.1; material.detailMap.bumpLevel = 0;
  const props = createProps(scene), chunks = continentChunks();
  createLakes(scene);
  const distance = (c: Chunk, x: number, z: number) => Math.hypot(Math.max(c.minX - x, 0, x - c.maxX), Math.max(c.minZ - z, 0, z - c.maxZ));
  const show = (chunk: Chunk, on: boolean) => { chunk.ground?.setEnabled(on); for (const m of chunk.dressing) m.setEnabled(on); };
  const build = (chunk: Chunk) => { chunk.ground = buildGround(scene, chunk, material); chunk.dressing = dress(chunk, props); releaseVertexCaches([chunk.ground, ...chunk.dressing]); };
  // Solid ground under the player from the first frame, wherever they arrive.
  for (const chunk of chunks) if (distance(chunk, start.x, start.z) < SOLID) { build(chunk); chunk.body = new PhysicsAggregate(chunk.ground!, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene); }
  let since = 1, revealed = false;
  scene.onDisposeObservable.add(() => { for (const c of chunks) c.body?.dispose(); });
  return {
    chunkCount: chunks.length,
    update(x, z) {
      since += 1;
      for (const chunk of chunks) {
        const d = distance(chunk, x, z);
        // Collision first: never let the player outrun the ground.
        if (d < SOLID && !chunk.body) { if (!chunk.ground) build(chunk); chunk.body = new PhysicsAggregate(chunk.ground!, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene); show(chunk, true); }
        else if (d > LOOSEN && chunk.body) { chunk.body.dispose(); chunk.body = null; }
      }
      // At most one new chunk drawn every few frames, nearest first, so walking on never stalls a frame for long.
      if (since < 4) return;
      since = 0;
      let next: Chunk | null = null, nearest = Infinity;
      for (const chunk of chunks) {
        const d = distance(chunk, x, z);
        if (chunk.ground) show(chunk, revealed || d < KEEP);
        else if (d < DRAW && d < nearest) { next = chunk; nearest = d; }
      }
      if (next) build(next);
    },
    revealAll() { revealed = true; for (const chunk of chunks) { if (!chunk.ground) build(chunk); show(chunk, true); } },
  };
}
