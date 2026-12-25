import { CITY_BOUNDS, isLand } from '../city/cityPlan';
import { MEADOW_BOUNDS } from './meadow';

/** Metres from land at which a shore map reads 255. */
export const SHORE_REACH = 32;
export interface ShoreMap {
  /** One byte per cell, rows along X: 0 on land, 255 at SHORE_REACH or further out. */
  readonly data: Uint8Array; readonly width: number; readonly height: number;
  /** Smallest X and Z, then the size along each, in metres. */
  readonly area: readonly [x: number, z: number, width: number, depth: number];
}

/** A rectangle of stone standing in the sea, turned about Y. */
export interface Footing { readonly x: number; readonly z: number; readonly width: number; readonly depth: number; readonly turn: number }

/** Distance from piers and towers in open water, one cell per metre. */
export function createFootingMap(footings: readonly Footing[]): ShoreMap {
  const margin = (f: Footing) => Math.ceil(Math.hypot(f.width, f.depth) / 2 + SHORE_REACH) + 2;
  const minX = Math.floor(Math.min(...footings.map(f => f.x - margin(f)))), minZ = Math.floor(Math.min(...footings.map(f => f.z - margin(f))));
  const width = Math.ceil(Math.max(...footings.map(f => f.x + margin(f)))) - minX, height = Math.ceil(Math.max(...footings.map(f => f.z + margin(f)))) - minZ;
  const data = new Uint8Array(width * height).fill(255);
  for (const f of footings) {
    const reach = margin(f), sin = Math.sin(f.turn), cos = Math.cos(f.turn), left = Math.floor(f.x) - minX, top = Math.floor(f.z) - minZ;
    for (let z = Math.max(0, top - reach); z < Math.min(height, top + reach); z++) for (let x = Math.max(0, left - reach); x < Math.min(width, left + reach); x++) {
      const dx = minX + x + .5 - f.x, dz = minZ + z + .5 - f.z, i = z * width + x;
      const away = Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - f.width / 2), Math.max(0, Math.abs(dx * sin + dz * cos) - f.depth / 2));
      data[i] = Math.min(data[i], away / SHORE_REACH * 255);
    }
  }
  return { data, width, height, area: [minX, minZ, width, height] };
}

/** Distance from the region's coast, one cell per metre: field, quays and breakwaters. */
export function createShoreMap(): ShoreMap {
  const minX = -200, minZ = -300, width = 170, height = 720, distance = new Float32Array(width * height);
  // The ground is drawn no further than these.
  const drawn = (x: number, z: number) => z > MEADOW_BOUNDS.minZ && z < CITY_BOUNDS.maxZ && isLand(x, z);
  for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) distance[z * width + x] = drawn(minX + x + .5, minZ + z + .5) ? 0 : SHORE_REACH;
  // Two sweeps of a chamfer transform.
  const relax = (x: number, z: number, dx: number, dz: number) => {
    if (x + dx < 0 || x + dx >= width || z + dz < 0 || z + dz >= height) return;
    const i = z * width + x; distance[i] = Math.min(distance[i], distance[(z + dz) * width + x + dx] + (dx && dz ? Math.SQRT2 : 1));
  };
  for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) { relax(x, z, -1, 0); relax(x, z, -1, -1); relax(x, z, 0, -1); relax(x, z, 1, -1); }
  for (let z = height - 1; z >= 0; z--) for (let x = width - 1; x >= 0; x--) { relax(x, z, 1, 0); relax(x, z, 1, 1); relax(x, z, 0, 1); relax(x, z, -1, 1); }
  // The sea beyond the map repeats its edge, so the edge is open water.
  for (let x = 0; x < width; x++) distance[x] = distance[(height - 1) * width + x] = SHORE_REACH;
  for (let z = 0; z < height; z++) distance[z * width] = distance[z * width + width - 1] = SHORE_REACH;
  return { data: Uint8Array.from(distance, value => value / SHORE_REACH * 255), width, height, area: [minX, minZ, width, height] };
}
