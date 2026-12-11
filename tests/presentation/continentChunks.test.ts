import { expect, it } from 'vitest';
import { continentChunks } from '../../src/presentation/region/continentTerrain';
import { CONTINENT_BOUNDS, continentHeight, inCore, onContinent } from '../../src/domain/continent/continent';
import { SEA_Y } from '../../src/domain/city/cityPlan';

it('tiles the whole continent, all but the open sea, with ground that never overlaps the city or the meadow', () => {
  const chunks = continentChunks();
  for (const c of chunks) {
    expect(c.maxX - c.minX).toBeLessThanOrEqual(160);
    expect(c.maxZ - c.minZ).toBeLessThanOrEqual(170);
    // Every inner point of a chunk is outside the core.
    for (const [fx, fz] of [[.01, .01], [.5, .5], [.99, .99], [.01, .99], [.99, .01]]) {
      expect(inCore(c.minX + (c.maxX - c.minX) * fx, c.minZ + (c.maxZ - c.minZ) * fz)).toBe(false);
    }
  }
  const b = CONTINENT_BOUNDS;
  for (let x = b.minX + 3; x < b.maxX; x += 37) for (let z = b.minZ + 3; z < b.maxZ; z += 41) {
    // Only open sea, far below the surface, may go without ground.
    if (!onContinent(x, z) || continentHeight(x, z) < SEA_Y - 3) continue;
    expect(chunks.some(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ), `${x},${z}`).toBe(true);
  }
});

it('builds no ground for open sea', () => {
  const chunks = continentChunks(), b = CONTINENT_BOUNDS;
  // The corners of the bounds are open sea now that a coast runs round the land.
  for (const [x, z] of [[b.maxX - 5, b.maxZ - 5], [b.maxX - 5, b.minZ + 5]]) expect(chunks.some(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ), `${x},${z}`).toBe(false);
});
