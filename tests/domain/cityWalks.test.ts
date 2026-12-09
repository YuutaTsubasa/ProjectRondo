import { describe, expect, it } from 'vitest';
import { createWalkGrid } from '../../src/domain/city/cityWalks';
import { CITY_LOTS, insideOutline } from '../../src/domain/city/cityPlan';

describe('city walks', () => {
  const grid = createWalkGrid([[-10, 50, 3]]);

  it('walks from the gate to the upper square by the grand stairs', () => {
    const from = grid.nearest(0, -50, 3)!, to = grid.nearest(82, 110, 3)!;
    const path = grid.path(from, to);
    expect(path).not.toBeNull();
    // Up three flights: the path has to pass the stair landings.
    expect(path!.some(([x, z]) => Math.hypot(x - 54, z - 50) < 12)).toBe(true);
    for (const [x, z] of path!) expect(CITY_LOTS.some(lot => insideOutline(x, z, lot.outline))).toBe(false);
  });

  it('keeps off obstacles and edges', () => {
    expect(grid.heightAt(-10, 50)).toBeNull();
    // The lower town's parapet edge, and a building.
    expect(grid.heightAt(53.2, 10)).toBeNull();
    expect(grid.heightAt(20, 10)).toBeNull();
    expect(grid.heightAt(-3, 60)).toBe(6);
  });

  it('walks the quay to the member street', () => {
    const path = grid.path(grid.nearest(-41, 100, 3)!, grid.nearest(-10, 150, 3)!);
    expect(path).not.toBeNull();
  });
});
