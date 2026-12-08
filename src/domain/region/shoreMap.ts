import { isLand } from '../city/cityPlan';

/** Metres from land at which a shore map reads 255. */
export const SHORE_REACH = 32;
export interface ShoreMap {
  /** One byte per cell, rows along X: 0 on land, 255 at SHORE_REACH or further out. */
  readonly data: Uint8Array; readonly width: number; readonly height: number;
  /** Smallest X and Z, then the size along each, in metres. */
  readonly area: readonly [x: number, z: number, width: number, depth: number];
}

/** Distance from the region's coast, one cell per metre: field, quays and breakwaters. */
export function createShoreMap(): ShoreMap {
  const minX = -200, minZ = -300, width = 170, height = 720, distance = new Float32Array(width * height);
  for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) distance[z * width + x] = isLand(minX + x + .5, minZ + z + .5) ? 0 : SHORE_REACH;
  // Two sweeps of a chamfer transform.
  const relax = (x: number, z: number, dx: number, dz: number) => {
    if (x + dx < 0 || x + dx >= width || z + dz < 0 || z + dz >= height) return;
    const i = z * width + x; distance[i] = Math.min(distance[i], distance[(z + dz) * width + x + dx] + Math.hypot(dx, dz));
  };
  for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) { relax(x, z, -1, 0); relax(x, z, -1, -1); relax(x, z, 0, -1); relax(x, z, 1, -1); }
  for (let z = height - 1; z >= 0; z--) for (let x = width - 1; x >= 0; x--) { relax(x, z, 1, 0); relax(x, z, 1, 1); relax(x, z, 0, 1); relax(x, z, -1, 1); }
  return { data: Uint8Array.from(distance, value => value / SHORE_REACH * 255), width, height, area: [minX, minZ, width, height] };
}
