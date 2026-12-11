import { describe, expect, it } from 'vitest';
import { BEACH_COURT, COURT_BED, COURT_ENTRY, COURT_FLOOR } from '../../src/domain/volleyball/beachCourt';
import { meadowHeight } from '../../src/domain/region/meadow';
import { regionPathDistance, REGION_PLACES } from '../../src/domain/region/regionLayout';

describe('beach court', () => {
  it('lies on dry, gently sloping sand clear of the paths and places', () => {
    let low = Infinity, nearest = Infinity;
    for (let x = COURT_BED.minX; x <= COURT_BED.maxX; x++) for (let z = COURT_BED.minZ; z <= COURT_BED.maxZ; z++) {
      low = Math.min(low, meadowHeight(x, z)); nearest = Math.min(nearest, regionPathDistance(x, z));
    }
    expect(nearest).toBeGreaterThan(2);
    expect(COURT_FLOOR - low).toBeLessThan(1.7);
    expect(low).toBeGreaterThan(-3);
    for (const p of REGION_PLACES) expect(Math.hypot(p.x - BEACH_COURT.x, p.z - BEACH_COURT.z)).toBeGreaterThan(14);
    expect(regionPathDistance(COURT_ENTRY.x, COURT_ENTRY.z)).toBeLessThan(25);
  });
});
