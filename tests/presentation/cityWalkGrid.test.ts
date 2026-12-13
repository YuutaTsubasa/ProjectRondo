import { describe, expect, it } from 'vitest';
import { CITY_TOWERS } from '../../src/domain/city/cityPlan';
import { createCityWalkGrid } from '../../src/presentation/city/cityFolk';

describe('the city walk grid', () => {
  const grid = createCityWalkGrid();
  it('keeps the townsfolk out of the towers on open ground', () => {
    const tower = CITY_TOWERS.find(t => t.id === 'white-tower')!;
    // Its foot is 4.2 m across from the middle; nobody walks within it.
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) for (const r of [0, 2, 4.2]) {
      expect(grid.heightAt(tower.x + Math.sin(a) * r, tower.z + Math.cos(a) * r)).toBeNull();
    }
    // The square round it is still walked.
    expect(grid.nearest(tower.x, tower.z, 9)).not.toBeNull();
  });
});
