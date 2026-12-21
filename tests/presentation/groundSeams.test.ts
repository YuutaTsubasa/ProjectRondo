import { describe, expect, it } from 'vitest';
import { groundTileData, type GroundTile } from '../../src/presentation/region/groundMesh';
import { cityGrass, groundColor, roadDistance } from '../../src/presentation/region/groundPaint';
import { FIELD, thinning, tileSprouts } from '../../src/presentation/region/fieldTiles';
import { CONTINENT_ROADS, landHeight } from '../../src/domain/continent/continent';
import { CITY_BOUNDS, SEA_Y } from '../../src/domain/city/cityPlan';
import { MEADOW_BOUNDS } from '../../src/domain/region/meadow';

const gap = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
/** The biggest jump in colour across a border, stepping `d` metres over it at each point. */
const jump = (points: [number, number][], nx: number, nz: number, d = .05) => Math.max(...points.map(([x, z]) =>
  gap(groundColor(x - nx * d, z - nz * d, landHeight(x, z)), groundColor(x + nx * d, z + nz * d, landHeight(x, z)))));
const line = (from: number, to: number, step = 3) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

describe('the ground where two regions meet', () => {
  it('keeps one colour across the meadow\'s west and south edges and the city\'s', () => {
    expect(jump(line(MEADOW_BOUNDS.minZ + 1, -64).map(z => [MEADOW_BOUNDS.maxX, z]), 1, 0)).toBeLessThan(.03);
    expect(jump(line(MEADOW_BOUNDS.minX + 1, 199).map(x => [x, MEADOW_BOUNDS.minZ]), 0, 1)).toBeLessThan(.03);
    expect(jump(line(-60, CITY_BOUNDS.maxZ - 1).map(z => [CITY_BOUNDS.maxX, z]), 1, 0)).toBeLessThan(.03);
    expect(jump(line(0, 199).map(x => [x, CITY_BOUNDS.maxZ]), 0, 1)).toBeLessThan(.03);
  });
  it('paints the city\'s hills the meadow\'s grass where the two meet', () => {
    for (const x of line(0, 199)) if (roadDistance(x, -63.05) > 8) expect(gap(cityGrass(x, -63, 0), groundColor(x, -63.05, 0))).toBeLessThan(.03);
  });
  it('lights and paints a tile\'s edge as its neighbour\'s', () => {
    const a: GroundTile = { minX: 200, maxX: 240, minZ: -240, maxZ: -200 }, b: GroundTile = { ...a, minX: 240, maxX: 280 }, n = 16;
    const left = groundTileData(a, n, n), right = groundTileData(b, n, n);
    for (let r = 0; r <= n; r++) {
      const i = r * (n + 1) + n, j = r * (n + 1);
      for (const key of ['positions', 'normals'] as const) expect(gap(left[key].slice(i * 3, i * 3 + 3), right[key].slice(j * 3, j * 3 + 3))).toBeLessThan(1e-6);
      expect(gap(left.colors.slice(i * 4, i * 4 + 4), right.colors.slice(j * 4, j * 4 + 4))).toBeLessThan(1e-6);
    }
  });
  it('faces every triangle of the grid upward', () => {
    const n = 8, { positions, indices } = groundTileData({ minX: 0, maxX: 20, minZ: -220, maxZ: -200 }, n, n), at = (i: number) => positions.slice(i * 3, i * 3 + 3);
    const ups = line(0, n * n * 2 - 1, 1).map(t => { const [p, q, s] = indices.slice(t * 3, t * 3 + 3).map(at); return Math.sign((q[2] - p[2]) * (s[0] - p[0]) - (q[0] - p[0]) * (s[2] - p[2])); });
    expect(new Set(ups).size).toBe(1);
  });
  it('carries each road out of the meadow without a break', () => {
    for (const road of CONTINENT_ROADS) for (let i = 0; i < Math.min(5, road.path.length - 1); i++) {
      const [ax, az] = road.path[i], [bx, bz] = road.path[i + 1];
      for (let t = 0; t <= 1; t += .1) expect(roadDistance(ax + (bx - ax) * t, az + (bz - az) * t)).toBeLessThan(6);
    }
  });
});
describe('the meadow\'s plants', () => {
  it('reach past the meadow\'s edges and thin out to nothing', () => {
    expect(FIELD.maxX).toBeGreaterThan(MEADOW_BOUNDS.maxX); expect(FIELD.minZ).toBeLessThan(MEADOW_BOUNDS.minZ);
    expect(thinning(100, -200)).toBe(1); expect(thinning(FIELD.maxX, -200)).toBe(0); expect(thinning(100, FIELD.minZ)).toBe(0);
    for (const x of line(-70, 0, 2)) if (landHeight(x, -150) < SEA_Y + 1.2) expect(thinning(x, -150)).toBe(0);
  });
  it('are all kept when sorted into tiles', () => {
    const sprouts = line(-70, 230, 7).map(x => ({ x, z: -x - 80, yaw: 0, scale: 1 }));
    expect(tileSprouts(sprouts).flat()).toHaveLength(sprouts.length);
  });
});
