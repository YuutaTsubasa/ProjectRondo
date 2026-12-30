import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { regionHeight } from '../../domain/region/regionLayout';
import type { TownBounds } from '../town/townAssets';
import { applyWind } from '../babylon/wind';
import { createNaturalFoliage, type FoliagePatch } from '../babylon/naturalFoliage';
import { BOULDER, PEBBLE, createMeadowStone } from './meadowStone';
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

/** A sprig of three small flowers on stems: five round petals and a yellow eye each. */
function flowerSprig(scene: Scene, petal: Color3, seed: number): Mesh {
  const random = rng(seed), positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  const stem = new Color3(.46, .72, .28), eye = new Color3(1, .82, .3);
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

/** A low round bush: a few leafy mounds, sunlit on top and cool underneath. */
function bush(scene: Scene, seed: number): Mesh {
  const random = rng(seed), mounds: FoliagePatch[] = [{ center: [0, .42, 0], radius: [.62, .5, .62], sprays: 26 }];
  for (let k = 0; k < 4; k++) {
    const a = (k + random() * .6) / 4 * Math.PI * 2, r = .34 + random() * .12;
    mounds.push({ center: [Math.cos(a) * .48, .26 + random() * .08, Math.sin(a) * .48], radius: [r, r * .85, r], sprays: 10 });
  }
  return createNaturalFoliage(scene, 'meadow-bush-' + seed, mounds, seed, true);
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
  const shapes = [[11, 1], [23, 1.2], [37, .85], [51, 1.35], [64, .95]].map(([seed, squash]) => createMeadowStone(scene, seed, squash, BOULDER));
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
  const pebbles = [71, 83, 97].map(seed => createMeadowStone(scene, seed, .9, PEBBLE)), strewn = pebbles.map(() => [] as [number, number, number, number, number][]);
  for (let i = 0; i < 100; i++) {
    const x = 194 - random() * 270, z = -70 - random() * 214;
    if (clear(x, z, 2.5)) strewn[i % pebbles.length].push([x, z, random() * Math.PI * 2, .25 + random() * .35, .1]);
  }
  pebbles.forEach((mesh, k) => { scatter(mesh, strewn[k]); out.receivers.push(mesh); });
  shapes.forEach((mesh, k) => {
    scatter(mesh, placed[k]);
    out.casters.push(mesh); out.receivers.push(mesh);
    // Big stones are solid; a sphere each is close enough for something this round.
    for (const [x, z, , size, sink] of placed[k]) if (size > 1) {
      const body = CreateSphere('meadow-stone-body', { diameter: size * .9, segments: 4 }, scene);
      body.position.set(x, regionHeight(x, z) + size * (.1 - sink), z); body.scaling.y = .6; body.isVisible = false; body.isPickable = false;
      new PhysicsAggregate(body, PhysicsShapeType.SPHERE, { mass: 0 }, scene);
    }
  });

  // Bushes round each grove and here and there along the paths.
  const kinds = [bush(scene, 7), bush(scene, 19)], bushes: Sprout[][] = [[], []];
  for (const [gx, gz] of groves) for (let k = 0; k < 7; k++) {
    const a = random() * Math.PI * 2, d = 7 + random() * 8, x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d;
    if (clear(x, z, 3)) bushes[k % 2].push({ x, z, yaw: random() * Math.PI * 2, scale: .9 + random() * .9 });
  }
  for (let i = 0; i < 110; i++) {
    const x = 194 - random() * 270, z = -70 - random() * 214;
    if (clear(x, z, 3.2) && !clear(x, z, 6)) bushes[i % 2].push({ x, z, yaw: random() * Math.PI * 2, scale: .8 + random() * .6 });
  }
  kinds.forEach((mesh, k) => { applyWind(mesh.material!, 1, .03); const tiles = plantTiles(scene, mesh, bushes[k], 170); out.casters.push(...tiles); out.receivers.push(...tiles); });
}
