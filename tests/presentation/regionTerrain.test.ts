// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { createRegionTerrain } from '../../src/presentation/region/regionTerrain';
import { FOUNDATION_Y } from '../../src/domain/city/cityPlan';
import { REGION_PLACES, regionHeight } from '../../src/domain/region/regionLayout';
import { MEADOW_BOUNDS, meadowHeight } from '../../src/domain/region/meadow';
import { onJetty } from '../../src/domain/fishing/jetty';
const aggregates = vi.hoisted(() => [] as { mesh: { name: string } }[]);
vi.mock('@babylonjs/core/Physics/v2/physicsAggregate', () => ({ PhysicsAggregate: class { constructor(mesh: { name: string }) { aggregates.push({ mesh }); } } }));
it('uses the same displaced mesh for visible ground and static support without covering town paving', () => {
  const engine = new NullEngine(), scene = new Scene(engine);
  try {
    const { ground } = createRegionTerrain(scene);
    const positions = ground.getVerticesData(VertexBuffer.PositionKind)!;
    let seam = 0;
    // The grid itself; the skirts that hang from its edges follow it.
    const { minX, maxX, minZ, maxZ } = MEADOW_BOUNDS, grid = (Math.ceil((maxX - minX) / 1.5) + 1) * (Math.ceil((maxZ - minZ) / 1.5) + 1);
    expect(positions.length / 3).toBeGreaterThan(grid);
    for (let i = 0; i < grid * 3; i += 3) {
      const [x, y, z] = positions.slice(i, i + 3);
      expect(z).toBeLessThanOrEqual(-63);
      // The ground under the cove's jetty: the deck stands on it, it is not part of it.
      expect(y).toBeCloseTo(onJetty(x, z) ? meadowHeight(x, z) : regionHeight(x, z), 4);
      if (z === -63) { seam++; if (x > -66) expect(y).toBeCloseTo(0, 6); if (x < -82) expect(y).toBeCloseTo(FOUNDATION_Y, 6); }
    }
    expect(seam).toBeGreaterThan(50);
    expect(aggregates.some(a => a.mesh === ground)).toBe(true);
    const box = ground.getBoundingInfo().boundingBox;
    for (const place of REGION_PLACES.filter(p => p.z < -63)) {
      expect(place.x).toBeGreaterThan(box.minimum.x);
      expect(place.x).toBeLessThan(box.maximum.x);
      expect(place.z).toBeGreaterThan(box.minimum.z);
      expect(place.z).toBeLessThan(box.maximum.z);
    }
  } finally { scene.dispose(); engine.dispose(); }
}, 20_000);

