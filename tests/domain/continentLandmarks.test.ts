import { describe, expect, it } from 'vitest';
import { BUTTES, LAVA_STREAMS } from '../../src/domain/continent/landmarks';
import { TOWNS, VOLCANO, coastInside, continentHeight, landWeights, nearestRoad } from '../../src/domain/continent/continent';
import { onDesertCourse } from '../../src/domain/minigames/desertBike';
import { LINE_CLEAR, lineDistance } from '../../src/domain/railway/islandLine';

/** Points round a butte's widest foot. */
const foot = (b: (typeof BUTTES)[number]) => Array.from({ length: 16 }, (_, i) => ({ x: b.x + Math.cos(i * Math.PI / 8) * b.radius * 1.3, z: b.z + Math.sin(i * Math.PI / 8) * b.radius * 1.3 }));

describe('the desert\'s buttes', () => {
  it('stand in the desert, on dry land', () => {
    expect(BUTTES.length).toBeGreaterThanOrEqual(10);
    for (const b of BUTTES) { expect(landWeights(b.x, b.z).desert).toBeGreaterThan(.7); expect(coastInside(b.x, b.z)).toBeGreaterThan(b.radius); }
  });
  it('leave the roads, the towns, the bikes\' course and the railway clear', () => {
    for (const b of BUTTES) for (const p of foot(b)) {
      expect(nearestRoad(p.x, p.z).distance).toBeGreaterThan(6);
      expect(lineDistance(p.x, p.z)).toBeGreaterThan(LINE_CLEAR);
      expect(onDesertCourse(p.x, p.z, 3)).toBe(false);
      for (const t of TOWNS) expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeGreaterThan(t.radius);
    }
  });
  it('leave room to walk between them', () => {
    BUTTES.forEach((a, i) => BUTTES.slice(i + 1).forEach(b => expect(Math.hypot(a.x - b.x, a.z - b.z) - (a.radius + b.radius) * 1.3).toBeGreaterThan(4)));
  });
});
describe('the lava streams', () => {
  it('run down from inside the crater, on the ground, clear of towns, roads and the railway', () => {
    for (const stream of LAVA_STREAMS) {
      expect(Math.hypot(stream[0].x - VOLCANO.x, stream[0].z - VOLCANO.z)).toBeLessThan(VOLCANO.crater);
      expect(stream.at(-1)!.y).toBeLessThan(stream[0].y - 20);
      for (const p of stream) {
        expect(p.width).toBeGreaterThan(0); expect(p.y).toBeCloseTo(continentHeight(p.x, p.z));
        expect(nearestRoad(p.x, p.z).distance).toBeGreaterThan(p.width + 3); expect(lineDistance(p.x, p.z)).toBeGreaterThan(LINE_CLEAR);
        for (const t of TOWNS) expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeGreaterThan(t.radius);
      }
    }
  });
});
