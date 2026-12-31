import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { continentHeight } from '../../domain/continent/continent';
import { BUTTES, LAVA_STREAMS, type Butte } from '../../domain/continent/landmarks';
import { noise } from '../city/cityCliffs';
import type { Rgb } from './groundPaint';
import { blend } from './paintedShape';

/** Beds of sandstone, from the foot of a butte to its top. */
const BEDS: readonly Rgb[] = [[.72, .42, .28], [.86, .55, .36], [.93, .68, .45], [.79, .47, .32], [.96, .78, .55], [.84, .53, .36]];
const RINGS = 15, SIDES = 22;

/** `round` when the last column stands on the first, so that no crease shows where they meet. */
function gridMesh(scene: Scene, name: string, rows: number, columns: number, positions: number[], colors: number[], round = false): Mesh {
  const indices: number[] = [], normals: number[] = [], mesh = new Mesh(name, scene), data = new VertexData();
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) { const a = r * (columns + 1) + c, b = a + 1, d = a + columns + 1; indices.push(a, b, d, b, d + 1, d); }
  VertexData.ComputeNormals(positions, indices, normals);
  if (round) for (let r = 0; r <= rows; r++) {
    const a = r * (columns + 1) * 3, b = a + columns * 3, sum = [0, 1, 2].map(k => normals[a + k] + normals[b + k]), length = Math.hypot(...sum) || 1;
    sum.forEach((v, k) => { normals[a + k] = normals[b + k] = v / length; });
  }
  data.positions = new Float32Array(positions); data.normals = new Float32Array(normals); data.colors = new Float32Array(colors); data.indices = indices;
  data.applyToMesh(mesh); mesh.useVertexColors = true; mesh.isPickable = false; mesh.freezeWorldMatrix();
  return mesh;
}

/** A cliff of beds, each stepping in or out a little, over a skirt of fallen sand, with a flat top. */
function butteMesh(scene: Scene, { x, z, radius, height }: Butte, index: number): Mesh {
  const positions: number[] = [], colors: number[] = [], foot = continentHeight(x, z);
  for (let r = 0; r <= RINGS; r++) for (let c = 0; c <= SIDES; c++) {
    const a = c % SIDES / SIDES * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a), up = Math.min(1, r / (RINGS - 1)), bed = Math.floor(up * 8.99 + index), top = r === RINGS;
    const wander = 1 + (noise(ux * 1.6 + index * 5, up * .7, uz * 1.6) - .5) * .7, cleft = 1 - .13 * Math.max(0, noise(ux * 5 + 20, index, uz * 5 + 20) * 2 - 1);
    // Out at the foot in a slope of rubble, then nearly sheer.
    const wide = top ? 0 : radius * wander * cleft * (.72 + .5 * Math.max(0, 1 - up / .24) ** 1.6 + (r % 3 === 0 ? .045 : 0) - up * .06), px = x + ux * wide, pz = z + uz * wide;
    const y = r === 0 ? continentHeight(px, pz) - 1 : foot + height * up * (top ? 1.015 : 1 + (noise(ux * 2 + index, 4, uz * 2) - .5) * .1 * up);
    const base = blend(BEDS[bed % BEDS.length], [.93, .77, .52], (.2 - up) * 5), shade = .92 + noise(px * .5, y * .7, pz * .5) * .18;
    positions.push(px, y, pz); colors.push(base[0] * shade, base[1] * shade, base[2] * shade, 1);
  }
  return gridMesh(scene, `continent-butte-${index}`, RINGS, SIDES, positions, colors, true);
}

/** A stream's bright middle, darkening to crust along its edges and toward its end. */
function streamMesh(scene: Scene, index: number): Mesh {
  const stream = LAVA_STREAMS[index], across = 6, positions: number[] = [], colors: number[] = [];
  stream.forEach((p, i) => {
    const before = stream[Math.max(0, i - 1)], after = stream[Math.min(stream.length - 1, i + 1)], length = Math.hypot(after.x - before.x, after.z - before.z), sx = -(after.z - before.z) / length, sz = (after.x - before.x) / length, down = i / (stream.length - 1);
    for (let c = 0; c <= across; c++) {
      const s = (c / across - .5) * 2, x = p.x + sx * s * p.width, z = p.z + sz * s * p.width;
      positions.push(x, continentHeight(x, z) + .75 - 1.1 * s ** 4, z);
      const heat = 1 - Math.abs(s) ** 1.6 - down * .35 + (noise(x * .35, 6, z * .35) - .5) * .8, color = heat > .5 ? blend([1, .36, .08], [1, .8, .3], heat * 2 - 1) : blend([.2, .07, .07], [1, .36, .08], heat * 2);
      colors.push(...color, 1);
    }
  });
  return gridMesh(scene, `continent-lava-stream-${index}`, stream.length - 1, across, positions, colors);
}

/** What each land is known by from far off: the desert's tables of rock, and the lava running down the volcano. */
export function createLandLandmarks(scene: Scene): void {
  const stone = new StandardMaterial('continent-butte', scene), lava = new StandardMaterial('continent-lava-stream', scene);
  stone.diffuseColor.setAll(.75); stone.ambientColor = stone.diffuseColor; stone.specularColor = Color3.Black(); stone.emissiveColor.set(.06, .07, .13); stone.backFaceCulling = false; stone.twoSidedLighting = false;
  // Unlit: a vertex's colour is multiplied into the light, and this is all the light there is.
  lava.disableLighting = true; lava.emissiveColor = Color3.White(); lava.backFaceCulling = false;
  BUTTES.forEach((butte, i) => { const mesh = butteMesh(scene, butte, i); mesh.material = stone; new PhysicsAggregate(mesh, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene); });
  LAVA_STREAMS.forEach((_, i) => { streamMesh(scene, i).material = lava; });
}
