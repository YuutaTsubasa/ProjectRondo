import { expect, it } from 'vitest';
import { continentChunks } from '../../src/presentation/region/continentTerrain';
import { CONTINENT_BOUNDS, inCore, onContinent } from '../../src/domain/continent/continent';

it('tiles the whole continent with ground that never overlaps the city or the meadow', () => {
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
    if (!onContinent(x, z)) continue;
    expect(chunks.some(c => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ), `${x},${z}`).toBe(true);
  }
});
