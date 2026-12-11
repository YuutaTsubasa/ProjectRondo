import { describe, expect, it } from 'vitest';
import { CITY_LOTS, CITY_TERRACES, insideOutline, type PlanPoint } from '../../src/domain/city/cityPlan';

/** The highest terrace under a point, the one a house there stands on. */
const terraceY = (x: number, z: number) => Math.max(-Infinity, ...CITY_TERRACES.filter(t => insideOutline(x, z, t.outline)).map(t => t.y));
/** Points every half metre along a closed outline. */
const along = (outline: readonly PlanPoint[]) => outline.flatMap(([ax, az], i) => {
  const [bx, bz] = outline[(i + 1) % outline.length], steps = Math.ceil(Math.hypot(bx - ax, bz - az) / .5);
  return Array.from({ length: steps }, (_, k) => [ax + (bx - ax) * k / steps, az + (bz - az) * k / steps] as const);
});

describe('city lots', () => {
  it('keeps every house plot on its own terrace, so no front hangs out over a lower one', () => {
    const off = CITY_LOTS.flatMap((lot, i) => {
      const out = along(lot.outline).filter(([x, z]) => terraceY(x, z) !== lot.y);
      return out.length ? [`lot ${i} at y ${lot.y}: ${out.length} points, first ${out[0].map(v => v.toFixed(1))}`] : [];
    });
    expect(off).toEqual([]);
  });
});
