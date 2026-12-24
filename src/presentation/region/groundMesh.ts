import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { landHeight } from '../../domain/continent/continent';
import { groundColor } from './groundPaint';
import { finish, type Steps } from './spreadWork';

export interface GroundTile { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
/** Metres the detail texture repeats over, laid out in the world so it runs on from tile to tile. */
const DETAIL = 8;
/** How far a tile's edge hangs down, so the hair-thin gaps where two grids meet do not show the sea. */
const SKIRT = .8;

/**
 * A tile of ground as plain arrays. Heights, slopes and colours all come from the land itself and not from the
 * tile's own triangles, so a tile's edge is lit and painted exactly as its neighbour's.
 */
export const groundTileData = (tile: GroundTile, columns: number, rows: number) => finish(groundTileSteps(tile, columns, rows));

/** The same, a row at a time. */
export function* groundTileSteps(tile: GroundTile, columns: number, rows: number) {
  const dx = (tile.maxX - tile.minX) / columns, dz = (tile.maxZ - tile.minZ) / rows, wide = columns + 3;
  const heights = new Float64Array(wide * (rows + 3));
  // One sample beyond every edge, for the slope there.
  for (let r = -1; r <= rows + 1; r++) {
    for (let c = -1; c <= columns + 1; c++) {
      if ((r < 0 || r > rows) && (c < 0 || c > columns)) continue;
      heights[(r + 1) * wide + c + 1] = landHeight(tile.minX + c * dx, tile.maxZ - r * dz);
    }
    yield;
  }
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let r = 0; r <= rows; r++) { yield; for (let c = 0; c <= columns; c++) {
    const at = (r + 1) * wide + c + 1, x = tile.minX + c * dx, z = tile.maxZ - r * dz, y = heights[at];
    const nx = (heights[at - 1] - heights[at + 1]) / (2 * dx), nz = (heights[at + wide] - heights[at - wide]) / (2 * dz), length = Math.hypot(nx, 1, nz);
    positions.push(x, y, z); normals.push(nx / length, 1 / length, nz / length); colors.push(...groundColor(x, z, y), 1); uvs.push(x / DETAIL, z / DETAIL);
  } }
  // Wound as Babylon's own ground.
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const a = r * (columns + 1) + c, b = a + 1, d = a + columns + 1, e = d + 1;
    indices.push(e, b, a, d, e, a);
  }
  const row = (r: number) => Array.from({ length: columns + 1 }, (_, c) => r * (columns + 1) + c), column = (c: number) => Array.from({ length: rows + 1 }, (_, r) => r * (columns + 1) + c);
  for (const edge of [row(0), row(rows), column(0), column(columns)]) {
    const first = positions.length / 3;
    for (const i of edge) {
      positions.push(positions[i * 3], positions[i * 3 + 1] - SKIRT, positions[i * 3 + 2]); normals.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
      colors.push(colors[i * 4], colors[i * 4 + 1], colors[i * 4 + 2], 1); uvs.push(uvs[i * 2], uvs[i * 2 + 1]);
    }
    for (let k = 0; k < edge.length - 1; k++) {
      const a = edge[k], b = edge[k + 1], c = first + k, d = c + 1;
      indices.push(a, b, c, b, d, c, a, c, b, b, c, d);
    }
  }
  return { positions, normals, colors, uvs, indices };
}

export const createGroundTile = (scene: Scene, name: string, tile: GroundTile, spacing: number, material: StandardMaterial): Mesh =>
  finish(createGroundTileSteps(scene, name, tile, spacing, material));

/** The same in steps; the mesh is made in the last one. */
export function* createGroundTileSteps(scene: Scene, name: string, tile: GroundTile, spacing: number, material: StandardMaterial): Steps<Mesh> {
  const arrays = yield* groundTileSteps(tile, Math.ceil((tile.maxX - tile.minX) / spacing), Math.ceil((tile.maxZ - tile.minZ) / spacing));
  yield;
  const data = new VertexData(), ground = new Mesh(name, scene);
  Object.assign(data, arrays);
  data.applyToMesh(ground);
  ground.useVertexColors = true; ground.material = material; ground.isPickable = false;
  return ground;
}
