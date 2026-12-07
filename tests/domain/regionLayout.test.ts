import {STAGE_IDS} from '../../src/domain/stage/stageIds';
import {REGION_VISTAS} from '../../src/domain/region/regionProgress';
import {CITY_LOTS,CITY_MARKERS,CITY_TOWERS,insideOutline} from '../../src/domain/city/cityPlan';
import { describe, expect, it } from 'vitest';
import { COURSE_RETURN, REGION_INTERACTION_PLACES, REGION_PLACES, REGION_SPAWN, REGION_TRAILS, regionHeight, regionLocation, isRegionPositionSafe } from '../../src/domain/region/regionLayout';

describe('first region traversal', () => {
  it('joins the town and outdoor road at exactly the same supported height', () => {
    for (let x = -5; x <= 5; x += .5) {
      expect(regionHeight(x, -63)).toBe(0);
      expect(Math.abs(regionHeight(x, -63.1))).toBeLessThan(.02);
    }
    expect(isRegionPositionSafe(REGION_SPAWN)).toBe(true);
  });
  it('keeps every authored trail continuously walkable with comfortable slopes', () => {
    for (const trail of REGION_TRAILS) for (let i = 1; i < trail.length; i++) {
      const [ax, az] = trail[i - 1], [bx, bz] = trail[i];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
      let previous = regionHeight(ax, az);
      for (let step = 1; step <= steps; step++) {
        const x = ax + (bx - ax) * step / steps, z = az + (bz - az) * step / steps;
        const y = regionHeight(x, z);
        expect(isRegionPositionSafe({ x, y: y + 1.3, z })).toBe(true);
        expect(Math.abs(y - previous) / (Math.hypot(bx - ax, bz - az) / steps)).toBeLessThan(.55);
        previous = y;
      }
    }
  });
  it('provides every stage and vista with safe, gently sloped interaction clearings', () => {
    expect(REGION_PLACES.map(p => p.id).sort()).toEqual([...STAGE_IDS,...REGION_VISTAS].sort());
    for (const place of REGION_PLACES) {
      const y = regionHeight(place.x, place.z);
      expect(isRegionPositionSafe({ ...place, y: y + 1.3 })).toBe(true);
      // City places stand on paving, some beside a parapet.
      if (place.z < -63) for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
        expect(Math.abs(regionHeight(place.x + dx, place.z + dz) - y)).toBeLessThan(.8);
      }
    }
  });
  it('recovers sea falls and invalid positions', () => {
    expect(isRegionPositionSafe({ x: -100, y: -3.2, z: 80 })).toBe(false);
    expect(isRegionPositionSafe({ x: -90, y: 1, z: -180 })).toBe(false);
    expect(isRegionPositionSafe({ x: 0, y: -13, z: -118 })).toBe(false);
    expect(isRegionPositionSafe({ x: NaN, y: 1, z: 0 })).toBe(false);
  });
});

describe('places in the city', () => {
  it('stand at their planned height, outside every building and tower', () => {
    for (const place of REGION_INTERACTION_PLACES.filter(p => p.z >= -63)) {
      const marker = CITY_MARKERS.find(m => m.id === place.id);
      if (marker) expect(Math.abs(regionHeight(place.x, place.z) - marker.y), place.id).toBeLessThan(.3);
      expect(CITY_LOTS.some(lot => insideOutline(place.x, place.z, lot.outline)), place.id).toBe(false);
      expect(CITY_TOWERS.some(t => Math.hypot(t.x - place.x, t.z - place.z) < t.half + 2), place.id).toBe(false);
    }
  });
  it('keeps interactions apart', () => {
    for (const a of REGION_INTERACTION_PLACES) for (const b of REGION_INTERACTION_PLACES) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z), a.id + ' ' + b.id).toBeGreaterThan(8);
  });
  it('returns from the skyway to the square beside its host', () => {
    const host = REGION_PLACES.find(p => p.id === 'course')!;
    expect(COURSE_RETURN.y - regionHeight(COURSE_RETURN.x, COURSE_RETURN.z)).toBeCloseTo(1.3);
    expect(Math.hypot(COURSE_RETURN.x - host.x, COURSE_RETURN.z - host.z)).toBeLessThan(4.1);
  });
  it('tells the aqueduct from the valley under it', () => {
    const deck = regionHeight(40, 309), valley = regionHeight(40, 309, 20);
    expect(deck - valley).toBeGreaterThan(20);
    expect(regionLocation(40, deck + 1, 309)).toContain('引水橋');
    expect(regionLocation(40, valley + 1, 309)).toContain('王城郊外');
  });
  it.each([[0, 1, -54, '王城南門'], [-3, 3, -5, '南門街'], [-5.6, 5.5, 9, '南門街'], [-4, 7, 45, '白塔廣場'], [-42, 3, 90, '港口碼頭'], [-12, 13, 143, '成員街'], [30, 13, 52.9, '大階梯'], [82, 31, 120, '上城'], [82, 37, 163, '白色王宮'], [-40, 47, 320, '北眺望台'], [-60, 0, 49, '碼頭棧橋']] as const)('names %s,%s,%s %s...', (x, y, z, name) => {
    expect(regionLocation(x, y, z)).toContain(name);
  });
});
