import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { MASONRY_METRES, createMasonry } from '../babylon/masonry';
import { buildCityBuildings, createFinish, linear, type CityFinish } from './cityBuildings';
import { COLORS, PAVING, buildCityGeometry, shade, triangles, type Rgb, type Triangles } from './cityGeometry';

function toMesh(scene: Scene, name: string, source: Triangles): Mesh {
  const mesh = new Mesh(name, scene), data = new VertexData();
  data.positions = source.positions; data.normals = source.normals; data.colors = source.colors;
  data.indices = Array.from({ length: source.positions.length / 3 }, (_, i) => i);
  data.applyToMesh(mesh);
  mesh.isPickable = false; mesh.freezeWorldMatrix();
  return mesh;
}
const collide = (scene: Scene, mesh: Mesh) => new PhysicsAggregate(mesh, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene);

/** Courses run level along walls and up the pitch of roofs; paving lies square to the map. */
function masonryUVs({ positions, normals }: Triangles): number[] {
  const uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = positions.slice(i, i + 3), [nx, ny, nz] = normals.slice(i, i + 3), flat = Math.hypot(nx, nz);
    if (flat < .3) uvs.push(x / MASONRY_METRES, z / MASONRY_METRES);
    else uvs.push((x * nz - z * nx) / flat / MASONRY_METRES, y / flat / MASONRY_METRES);
  }
  return uvs;
}
/** Triangles grouped by the map square they stand in, so far blocks can be skipped by the camera and the shadows. */
function inCells(source: Triangles, cell: number): Triangles[] {
  const cells = new Map<string, Triangles>();
  for (let i = 0; i < source.positions.length; i += 9) {
    const key = `${Math.floor(source.positions[i] / cell)},${Math.floor(source.positions[i + 2] / cell)}`, into = cells.get(key) ?? triangles();
    cells.set(key, into);
    for (let k = 0; k < 9; k++) { into.positions.push(source.positions[i + k]); into.normals.push(source.normals[i + k]); }
    for (let k = 0; k < 12; k++) into.colors.push(source.colors[i / 3 * 4 + k]);
  }
  return [...cells.values()];
}
/** Draws finished stonework, one mesh per kind and map square. */
export function createFinishMeshes(scene: Scene, name: string, finish: CityFinish, cell = Infinity): Mesh[] {
  const plain = (scene.getMaterialByName('city-plain') ?? new PBRMaterial('city-plain', scene)) as PBRMaterial;
  plain.roughness = .75; plain.metallic = 0; plain.environmentIntensity = .3; plain.backFaceCulling = false;
  return (['wall', 'paving', 'slate', 'plain'] as const).flatMap(kind => (cell < Infinity ? inCells(finish[kind], cell) : finish[kind].positions.length ? [finish[kind]] : []).map(part => {
    const mesh = toMesh(scene, `${name}-${kind}`, part);
    mesh.material = kind === 'plain' ? plain : scene.getMaterialByName(`masonry-${kind}`) ?? createMasonry(scene, kind);
    mesh.material.backFaceCulling = false;
    if (kind !== 'plain') mesh.setVerticesData('uv', masonryUVs(part));
    return mesh;
  }));
}

/** What each greybox colour becomes in the finished city. */
const FINISH = new Map<string, readonly [keyof CityFinish, Rgb]>([
  [COLORS.wall, 'wall', '#c9bda6'], [COLORS.rock, 'plain', '#8b8474'], [COLORS.street, 'paving', '#d2c6b0'], [COLORS.steps, 'paving', '#ddd2bd'], [shade(COLORS.steps, .9), 'paving', '#cfc3ad'],
  [COLORS.white, 'wall', '#dad0bd'], [COLORS.parapet, 'wall', '#e2d9c8'], [COLORS.wood, 'plain', '#86684a'], ...Object.values(PAVING).map(color => [color, 'paving', '#b9ad98'] as const),
].map(([color, kind, hex]) => [String(color), [kind, linear(hex as string)]] as const) as never);
function dress(source: Triangles, into: CityFinish): void {
  for (let i = 0; i < source.positions.length / 9; i++) {
    const found = FINISH.get(String(source.colors.slice(i * 12, i * 12 + 3)));
    if (!found) throw new Error('A city surface has no finish');
    const [kind, color] = found;
    into[kind].positions.push(...source.positions.slice(i * 9, i * 9 + 9)); into[kind].normals.push(...source.normals.slice(i * 9, i * 9 + 9));
    for (let k = 0; k < 3; k++) into[kind].colors.push(...color, 1);
  }
}
/** Averages the terrain's facets so the hills are round, and matches it to the meadow outside the gate. */
function soften(scene: Scene, ground: Mesh, { positions, normals }: Triangles): Material {
  const sums = new Map<string, number[]>(), key = (i: number) => `${positions[i].toFixed(2)},${positions[i + 2].toFixed(2)}`;
  for (let i = 0; i < positions.length; i += 3) { const sum = sums.get(key(i)) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) sum[k] += normals[i + k]; sums.set(key(i), sum); }
  ground.setVerticesData('normal', positions.flatMap((_, i) => { if (i % 3) return []; const sum = sums.get(key(i))!, length = Math.hypot(...sum); return sum.map(v => v / length); }));
  ground.setVerticesData('uv', positions.flatMap((x, i) => i % 3 ? [] : [x / 8, positions[i + 2] / 8]));
  const grass = new StandardMaterial('city-grass', scene), detail = new Texture('/textures/meadow-detail.png', scene);
  grass.diffuseColor.set(.7, .7, .7); grass.specularColor = Color3.Black(); grass.backFaceCulling = false;
  detail.gammaSpace = false; grass.detailMap.texture = detail; grass.detailMap.isEnabled = true; grass.detailMap.diffuseBlendLevel = 1.1; grass.detailMap.bumpLevel = 0;
  return grass;
}

/** The city's meshes and Havok bodies. `preview` is the plain greybox with marker posts and a stand-in field; the region gets the finished city, hosts and the real meadow. */
export function createCityWorld(scene: Scene, preview = true): { readonly casters: readonly Mesh[]; readonly receivers: readonly Mesh[] } {
  const geometry = buildCityGeometry(preview, !preview), collision = toMesh(scene, 'city-collision', geometry.collision), ground = toMesh(scene, 'city-terrain', geometry.terrain);
  collision.isVisible = false;
  collide(scene, collision); collide(scene, ground);
  if (!preview) {
    const finish = createFinish(), streets = createFinish();
    dress(geometry.solid, finish); dress(geometry.paint, streets); buildCityBuildings(finish);
    ground.material = soften(scene, ground, geometry.terrain);
    const city = createFinishMeshes(scene, 'city', finish, 100), paint = createFinishMeshes(scene, 'city-streets', streets), overlay = createMasonry(scene, 'paving');
    overlay.name = 'city-street-paving'; overlay.zOffset = -2; overlay.backFaceCulling = false;
    for (const mesh of paint) mesh.material = overlay;
    return { casters: city, receivers: [...city, ...paint, ground] };
  }
  const material = (name: string) => {
    const result = new StandardMaterial(name, scene);
    result.diffuseColor = new Color3(.8, .8, .8); result.specularColor = Color3.Black(); result.backFaceCulling = false;
    return result;
  };
  const stone = material('city-greybox'), paint = material('city-greybox-paint');
  paint.zOffset = -2;
  const solid = toMesh(scene, 'city-solid', geometry.solid), streets = toMesh(scene, 'city-streets', geometry.paint), markers = toMesh(scene, 'city-markers', geometry.markers);
  solid.material = ground.material = markers.material = stone; streets.material = paint;
  return { casters: [solid, markers], receivers: [solid, ground, streets] };
}
