import type { Scene } from '@babylonjs/core/scene';
import { releaseVertexCaches } from '../babylon/vertexCaches';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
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
import {
  CONTINENT_BOUNDS, TOWNS, VOLCANO, continentHeight, landWeights, nearestRoad,
} from '../../domain/continent/continent';

/** A piece of the continent's ground, built, drawn and made solid only near the player. */
interface Chunk {
  readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number;
  ground: Mesh | null; dressing: Mesh[]; body: PhysicsAggregate | null;
}
const SPACING = 2.5;
/** Milliseconds a frame spent building: a share of the frame, so a slow machine still gets its land in good time. */
const BUDGET = { least: 3, most: 10, share: .15 } as const;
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

function* buildGround(scene: Scene, chunk: Chunk, material: StandardMaterial): Steps<Mesh> {
  const ground = yield* createGroundTileSteps(scene, `continent-ground-${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`, chunk, SPACING, material);
  ground.freezeWorldMatrix();
  return ground;
}

/** One shape per kind of plant or stone, scattered as thin instances. */
function createProps(scene: Scene) {
  const paint = (name: string, hex: string, glow = 0) => {
    const m = new StandardMaterial(`continent-${name}`, scene), c = Color3.FromHexString(hex);
    m.diffuseColor = c; m.ambientColor = c; m.specularColor = Color3.Black(); m.emissiveColor = c.scale(glow); return m;
  };
  const shape = (name: string, parts: Mesh[]) => { const mesh = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!; mesh.name = `continent-${name}`; mesh.isVisible = false; mesh.isPickable = false; return mesh; };
  // Trees carry their own colours, dark below and sunlit above, so a whole forest is one material.
  const leafy = new StandardMaterial('continent-trees', scene); leafy.specularColor = Color3.Black(); leafy.ambientColor = Color3.White(); leafy.emissiveColor.setAll(.1);
  const shade = (mesh: Mesh, from: string, to: string, low: number, high: number) => {
    const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!, a = Color3.FromHexString(from), b = Color3.FromHexString(to), colors: number[] = [];
    for (let i = 0; i < positions.length; i += 3) { const c = Color3.Lerp(a, b, Math.max(0, Math.min(1, (positions[i + 1] - low) / (high - low)))); colors.push(c.r, c.g, c.b, 1); }
    mesh.setVerticesData(VertexBuffer.ColorKind, colors); mesh.material = leafy; return mesh;
  };
  const trunk = (height: number, top: number, bottom: number) => {
    const mesh = CreateCylinder('t', { height, diameterTop: top, diameterBottom: bottom, tessellation: 6 }, scene); mesh.position.y = height / 2;
    return shade(mesh, '#5a3f2a', '#8a6644', -height / 2, height / 2);
  };
  const tree = (name: string, parts: Mesh[]) => { const mesh = shape(name, parts); mesh.useVertexColors = true; return mesh; };
  const pine = () => tree('pine', [trunk(3, .35, .5), ...[[2.1, 4.4, 3.4], [4.1, 3.4, 3.1], [5.9, 2.3, 3.1]].map(([y, wide, high]) => {
    const skirt = CreateCylinder('c', { height: high, diameterTop: 0, diameterBottom: wide, tessellation: 8 }, scene); skirt.position.y = y + high / 2; skirt.rotation.y = y;
    return shade(skirt, '#1f5230', '#4f8f45', -high / 2, high / 2);
  })]);
  const broadleaf = () => {
    const crown = CreateSphere('c', { diameter: 5, segments: 5 }, scene), positions = crown.getVerticesData(VertexBuffer.PositionKind)!;
    // Swells push the ball out into boughs, and its underside is flatter.
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]], f = 1 + .13 * Math.sin(x * 1.7 + y * 1.1) + .12 * Math.sin(z * 1.9 - y * 1.4 + 1);
      positions[i] = x * f; positions[i + 1] = y * f * (y < 0 ? .62 : .9); positions[i + 2] = z * f;
    }
    crown.setVerticesData(VertexBuffer.PositionKind, positions); crown.position.y = 4.9;
    return tree('broadleaf', [trunk(3.4, .4, .6), shade(crown, '#2f6a30', '#86bd4c', -1.5, 2.4)]);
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
function* dress(chunk: Chunk, props: Props): Steps {
  let seed = Math.abs(Math.floor(chunk.minX * 73856093) ^ Math.floor(chunk.minZ * 19349663)) || 1;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const placed = new Map<Mesh, number[]>();
  const plant = (mesh: Mesh, x: number, y: number, z: number, scale: number) => {
    const m = Matrix.Compose(new Vector3(scale, scale, scale), Quaternion.RotationAxis(Vector3.Up(), random() * Math.PI * 2), new Vector3(x, y, z));
    let list = placed.get(mesh); if (!list) placed.set(mesh, list = []);
    m.copyToArray(list, list.length);
  };
  const area = (chunk.maxX - chunk.minX) * (chunk.maxZ - chunk.minZ);
  for (let n = 0; n < area / 45; n++) {
    if (n % 32 === 0) yield;
    const x = chunk.minX + random() * (chunk.maxX - chunk.minX), z = chunk.minZ + random() * (chunk.maxZ - chunk.minZ);
    if (nearestRoad(x, z).distance < 6 || TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.radius + 6) || onDesertCourse(x, z, 1)) continue;
    // Clear under the railway. The dice are thrown all the same, so everything else stays where it always was.
    const clear = lineDistance(x, z) < LINE_CLEAR, put = clear ? () => void random() : plant;
    const y = continentHeight(x, z), w = landWeights(x, z), roll = random(), size = .75 + random() * .6;
    if (y < 2.5) continue; // the sea and its sand
    // By the meadow and the city the ground is still their grass: their trees, not the desert's or the ice's.
    if (w.forest <= .55 && random() > coreDistance(x, z) / 120) { if (roll < .1) put(props.broadleaf, x, y, z, size); else if (roll < .12) put(props.stone, x, y, z, size); continue; }
    if (y > 75 && w.volcano < .5) { if (roll < .025) put(props.snowrock, x, y, z, size * 1.5); continue; }
    if (w.forest > .55) { if (roll < .7) put(roll < .3 ? props.pine : props.broadleaf, x, y, z, size); else if (roll < .73) put(props.stone, x, y, z, size); }
    else if (w.desert > .55) { if (roll < .025) put(props.cactus, x, y, z, size); else if (roll < .04) put(props.stone, x, y, z, size * 1.4); }
    else if (w.volcano > .55) { if (roll < .07) put(props.basalt, x, y, z, size * 1.6); }
    else if (w.ice > .55) { if (roll < .035) put(props.spike, x, y, z, size); else if (roll < .055) put(props.snowrock, x, y, z, size); }
  }
  for (const [source, list] of placed) {
    yield;
    const copy = source.clone(`${source.name}-${chunk.minX.toFixed(0)}-${chunk.minZ.toFixed(0)}`, null, true)!;
    // Thin instance buffers live on the geometry: each chunk needs its own, or the last chunk's plants show everywhere.
    copy.makeGeometryUnique();
    copy.isVisible = true; copy.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true);
    copy.isPickable = false; copy.alwaysSelectAsActiveMesh = false; copy.thinInstanceRefreshBoundingInfo(false);
    releaseVertexCaches([copy]);
    // Its ground may have been left behind and hidden while this was being worked out.
    copy.setEnabled(chunk.ground!.isEnabled()); chunk.dressing.push(copy);
  }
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
  material.diffuseColor = new Color3(.7, .7, .7); material.ambientColor = material.diffuseColor; material.specularColor = Color3.Black(); material.emissiveColor = MEADOW_SHADE;
  const detail = new Texture('/textures/meadow-detail.png', scene);
  detail.gammaSpace = false;
  material.detailMap.texture = detail; material.detailMap.isEnabled = true; material.detailMap.diffuseBlendLevel = 1.1; material.detailMap.bumpLevel = 0;
  const props = createProps(scene), chunks = continentChunks();
  createLakes(scene);
  const distance = (c: Chunk, x: number, z: number) => Math.hypot(Math.max(c.minX - x, 0, x - c.maxX), Math.max(c.minZ - z, 0, z - c.maxZ));
  const show = (chunk: Chunk, on: boolean) => { chunk.ground?.setEnabled(on); for (const m of chunk.dressing) m.setEnabled(on); };
  function* steps(chunk: Chunk): Steps { chunk.ground = yield* buildGround(scene, chunk, material); releaseVertexCaches([chunk.ground]); yield* dress(chunk, props); }
  // The chunk being built a little each frame.
  let job: { readonly chunk: Chunk; readonly steps: Steps } | null = null;
  const build = (chunk: Chunk) => { if (job?.chunk === chunk) { finish(job.steps); job = null; } else finish(steps(chunk)); };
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
      if (since >= 4) { since = 0; for (const chunk of chunks) if (chunk.ground) show(chunk, revealed || distance(chunk, x, z) < KEEP); }
      // The rest is built nearest first, a few milliseconds a frame, so no frame waits for a whole chunk.
      if (!job) {
        let next: Chunk | null = null, nearest = DRAW;
        for (const chunk of chunks) { const d = distance(chunk, x, z); if (!chunk.ground && d < nearest) { next = chunk; nearest = d; } }
        if (next) job = { chunk: next, steps: steps(next) };
      }
      if (job && runFor(job.steps, Math.max(BUDGET.least, Math.min(BUDGET.most, scene.getEngine().getDeltaTime() * BUDGET.share)))) job = null;
    },
    revealAll() { revealed = true; if (job) build(job.chunk); for (const chunk of chunks) { if (!chunk.ground) build(chunk); show(chunk, true); } },
  };
}
