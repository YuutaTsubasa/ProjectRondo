import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { regionHeight } from '../../domain/region/regionLayout';
import type { TownBounds } from '../town/townAssets';
import { applyWind } from '../babylon/wind';
import { rng } from '../../domain/math/rng';
import { FIELD, FIELD_DEPTH, FIELD_WIDTH, plantTiles, thinning, type Sprout } from './fieldTiles';

/** Whether a point is open meadow, `road` metres from any path. */
export type Clear = (x: number, z: number, road?: number) => boolean;
interface Out { casters: AbstractMesh[]; receivers: AbstractMesh[]; cameraSolids: TownBounds[] }

const flat = (scene: Scene, name: string, emissive: number) => {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.White(); m.specularColor = Color3.Black(); m.emissiveColor.setAll(emissive);
  return m;
};

/**
 * A stone of its own shape: a squashed sphere bent by a few seeded swells, pale grey and warm,
 * with moss on whatever faces up. Seam copies share positions, and normals are welded so it stays round.
 */
function stone(scene: Scene, seed: number, squash: number): Mesh {
  const random = rng(seed), mesh = CreateSphere('meadow-stone-' + seed, { diameter: 1, segments: 12 }, scene);
  const waves = Array.from({ length: 4 }, () => [random() * 6 - 3, random() * 6 - 3, random() * 6 - 3, random() * 6, .05 + random() * .09]);
  const stretch = [.85 + random() * .5, squash, .8 + random() * .4];
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    let f = 1;
    for (const [a, b, c, phase, amount] of waves) f += amount * Math.sin(a * x + b * y + c * z + phase);
    // A flatter underside sits on the grass.
    const under = y < 0 ? .7 : 1;
    positions[i] = x * f * stretch[0]; positions[i + 1] = y * f * stretch[1] * under; positions[i + 2] = z * f * stretch[2];
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, mesh.getIndices()!, normals);
  const sums = new Map<string, Vector3>(), keys: string[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const key = [positions[i], positions[i + 1], positions[i + 2]].map(n => Math.round(n * 1e5)).join(',');
    keys.push(key);
    const n = new Vector3(normals[i], normals[i + 1], normals[i + 2]);
    if (sums.has(key)) sums.get(key)!.addInPlace(n); else sums.set(key, n);
  }
  for (const n of sums.values()) n.normalize();
  const colors: number[] = [], base = new Color3(.8, .77, .7), shade = new Color3(.42, .43, .46), moss = new Color3(.47, .66, .27);
  keys.forEach((key, i) => {
    const n = sums.get(key)!; n.toArray(normals, i * 3);
    let c = Color3.Lerp(shade, base, Math.max(0, Math.min(1, n.y * .5 + .5)));
    const top = Math.max(0, Math.min(1, (n.y - .55) / .3 + Math.sin(positions[i * 3] * 9 + positions[i * 3 + 2] * 7) * .3));
    c = Color3.Lerp(c, moss, top * .85);
    colors.push(c.r, c.g, c.b, 1);
  });
  mesh.setVerticesData(VertexBuffer.PositionKind, positions);
  mesh.setVerticesData(VertexBuffer.NormalKind, normals);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  mesh.refreshBoundingInfo();
  return mesh;
}

/** A sprig of three small flowers on stems: five round petals and a yellow eye each. */
function flowerSprig(scene: Scene, petal: Color3, seed: number): Mesh {
  const random = rng(seed), positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  const stem = new Color3(.36, .6, .22), eye = new Color3(1, .82, .3);
  const vertex = (x: number, y: number, z: number, c: Color3) => { positions.push(x, y, z); normals.push(0, 1, 0); colors.push(c.r, c.g, c.b, 1); return positions.length / 3 - 1; };
  for (let k = 0; k < 3; k++) {
    const ox = (random() - .5) * .34, oz = (random() - .5) * .34, h = .22 + random() * .2, r = .045 + random() * .025;
    // Stem: a thin crossed ribbon.
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const a = vertex(ox - dx * .008, 0, oz - dz * .008, stem), b = vertex(ox + dx * .008, 0, oz + dz * .008, stem), c = vertex(ox, h, oz, stem);
      indices.push(a, b, c);
    }
    const centre = vertex(ox, h + .004, oz, eye), turn = random() * Math.PI;
    // Five round petals: each a notch, two shoulders and a tip.
    const outline = [[-.63, .3], [-.32, .88], [0, 1], [.32, .88]] as const;
    const ring = Array.from({ length: 20 }, (_, j) => {
      const [offset, reach] = outline[j % 4], a = turn + Math.floor(j / 4) / 5 * Math.PI * 2 + offset;
      return vertex(ox + Math.cos(a) * r * reach, h + reach * .008, oz + Math.sin(a) * r * reach, reach < .5 ? Color3.Lerp(petal, eye, .35) : petal);
    });
    for (let j = 0; j < 20; j++) indices.push(centre, ring[j], ring[(j + 1) % 20]);
  }
  const mesh = new Mesh('meadow-flowers-' + seed, scene), data = new VertexData();
  data.positions = positions; data.normals = normals; data.colors = colors; data.indices = indices; data.applyToMesh(mesh);
  return mesh;
}

/** A low round bush of overlapping leafy lumps, lit from above. */
function bush(scene: Scene, seed: number): Mesh {
  const random = rng(seed), parts: Mesh[] = [];
  for (let k = 0; k < 5; k++) {
    const lump = CreateSphere('bush-lump', { diameter: 1, segments: 7 }, scene), s = .7 + random() * .45, a = random() * Math.PI * 2, d = k ? .45 : 0;
    lump.scaling.set(s, s * .78, s); lump.position.set(Math.cos(a) * d, .35 + random() * .15, Math.sin(a) * d);
    parts.push(lump);
  }
  const mesh = Mesh.MergeMeshes(parts, true)!;
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!, normals = mesh.getVerticesData(VertexBuffer.NormalKind)!, colors: number[] = [];
  const low = new Color3(.2, .45, .22), high = new Color3(.55, .8, .3);
  for (let i = 0; i < positions.length; i += 3) {
    const c = Color3.Lerp(low, high, Math.max(0, Math.min(1, normals[i + 1] * .55 + positions[i + 1] * .45)));
    colors.push(c.r, c.g, c.b, 1);
  }
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  mesh.name = 'meadow-bush-' + seed;
  return mesh;
}

/** Thin instances of `mesh` at each [x, z, yaw, scale, sink]. */
function scatter(mesh: Mesh, places: readonly (readonly [number, number, number, number, number])[]): void {
  const matrices = new Float32Array(places.length * 16), size = new Vector3(), at = new Vector3(), turn = new Quaternion(), m = new Matrix();
  places.forEach(([x, z, yaw, scale, sink], i) => {
    size.setAll(scale); at.set(x, regionHeight(x, z) - sink * scale, z);
    Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, turn); Matrix.ComposeToRef(size, turn, at, m); m.copyToArray(matrices, i * 16);
  });
  mesh.thinInstanceSetBuffer('matrix', matrices, 16);
  mesh.isPickable = false;
}

/**
 * The meadow's small things, picture-book style: drifts of flowers, a few outcrops of different stones
 * rather than one boulder copied everywhere, and round bushes at the groves' edges.
 */
export function createMeadowDressing(scene: Scene, clear: Clear, groves: readonly (readonly [number, number])[], out: Out): void {
  const random = rng(40417);
  // Flowers: drifts where a slow noise is high, each drift mostly one colour.
  const petals = ['#fffdf4', '#ffd23f', '#ff79ae', '#5f9dff'].map(h => Color3.FromHexString(h));
  const flowerMaterial = flat(scene, 'meadow-flower', .16);
  flowerMaterial.backFaceCulling = false;
  applyWind(flowerMaterial, .5, .05);
  const drifts: Sprout[][] = petals.map(() => []);
  for (let i = 0; i < 112000; i++) {
    const x = FIELD.maxX - random() * FIELD_WIDTH, z = FIELD.maxZ - random() * FIELD_DEPTH;
    const field = Math.sin(x * .07 + Math.sin(z * .05) * 1.7) * Math.cos(z * .06 + x * .02);
    if (field < .3 || !clear(x, z, 2.6) || random() > thinning(x, z)) continue;
    const kind = Math.floor((Math.sin(x * .021 - z * .017) * .5 + .5) * 3.999 + (random() < .15 ? 1 : 0)) % 4;
    drifts[kind].push({ x, z, yaw: random() * Math.PI * 2, scale: 1.5 + random() * .9 });
  }
  petals.forEach((petal, k) => {
    const mesh = flowerSprig(scene, petal, 300 + k); mesh.material = flowerMaterial; mesh.useVertexColors = true;
    out.receivers.push(...plantTiles(scene, mesh, drifts[k], 170));
  });

  // Stones: a handful of outcrops, each one large stone and a few smaller ones of other shapes, half sunk.
  const stoneMaterial = flat(scene, 'meadow-stone', .16);
  const shapes = [stone(scene, 11, .85), stone(scene, 23, 1), stone(scene, 37, .72), stone(scene, 51, 1.15), stone(scene, 64, .8)];
  const placed = shapes.map(() => [] as [number, number, number, number, number][]);
  const solid = (x: number, z: number, size: number, yaw: number, shape: number) => {
    const y = regionHeight(x, z), half = size * .5;
    if (size > 1) out.cameraSolids.push({ min: new Vector3(x - half, y - size * .2, z - half), max: new Vector3(x + half, y + size * .35, z + half) });
    placed[shape].push([x, z, yaw, size, .02]);
  };
  let outcrops = 0;
  for (let attempt = 0; attempt < 500 && outcrops < 19; attempt++) {
    const x = 192 - random() * 264, z = -78 - random() * 204;
    if (!clear(x, z, 6)) continue;
    const big = 1.8 + random() * 1.6, first = Math.floor(random() * shapes.length);
    solid(x, z, big, random() * Math.PI * 2, first);
    const extra = 1 + Math.floor(random() * 3);
    for (let k = 0; k < extra; k++) {
      const a = random() * Math.PI * 2, d = big * (.6 + random() * .5), sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (clear(sx, sz, 4)) solid(sx, sz, big * (.3 + random() * .35), random() * Math.PI * 2, (first + 1 + k) % shapes.length);
    }
    outcrops++;
  }
  // Pebbles in the grass, too small to stop anyone.
  for (let i = 0; i < 100; i++) {
    const x = 194 - random() * 270, z = -70 - random() * 214;
    if (clear(x, z, 2.5)) placed[i % shapes.length].push([x, z, random() * Math.PI * 2, .25 + random() * .35, .15]);
  }
  shapes.forEach((mesh, k) => {
    mesh.material = stoneMaterial; mesh.useVertexColors = true; scatter(mesh, placed[k]);
    out.casters.push(mesh); out.receivers.push(mesh);
    // Big stones are solid; a sphere each is close enough for something this round.
    for (const [x, z, , size, sink] of placed[k]) if (size > 1) {
      const body = CreateSphere('meadow-stone-body', { diameter: size * .9, segments: 4 }, scene);
      body.position.set(x, regionHeight(x, z) + size * (.1 - sink), z); body.scaling.y = .6; body.isVisible = false; body.isPickable = false;
      new PhysicsAggregate(body, PhysicsShapeType.SPHERE, { mass: 0 }, scene);
    }
  });

  // Bushes round each grove and here and there along the paths.
  const bushMaterial = flat(scene, 'meadow-bush', .1);
  applyWind(bushMaterial, 2, .04);
  const kinds = [bush(scene, 7), bush(scene, 19)], bushes: [number, number, number, number, number][][] = [[], []];
  for (const [gx, gz] of groves) for (let k = 0; k < 7; k++) {
    const a = random() * Math.PI * 2, d = 7 + random() * 8, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
    if (clear(x, z, 3)) bushes[k % 2].push([x, z, random() * Math.PI * 2, .8 + random() * .9, .1]);
  }
  for (let i = 0; i < 110; i++) {
    const x = 194 - random() * 270, z = -70 - random() * 214;
    if (clear(x, z, 3.2) && !clear(x, z, 6)) bushes[i % 2].push([x, z, random() * Math.PI * 2, .7 + random() * .6, .1]);
  }
  kinds.forEach((mesh, k) => { mesh.material = bushMaterial; mesh.useVertexColors = true; scatter(mesh, bushes[k]); out.casters.push(mesh); out.receivers.push(mesh); });
}
