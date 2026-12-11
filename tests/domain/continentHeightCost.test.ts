import { beforeEach, describe, expect, it, vi } from 'vitest';

// Counts how often the continent asks for the city's height, which tests every terrace and deck.
const calls = vi.hoisted(() => ({ city: 0 }));
vi.mock('../../src/domain/city/cityPlan', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/domain/city/cityPlan')>();
  return { ...actual, cityTerrainHeight: (x: number, z: number) => { calls.city++; return actual.cityTerrainHeight(x, z); } };
});
const { continentHeight } = await import('../../src/domain/continent/continent');
const { CITY_BOUNDS } = await import('../../src/domain/city/cityPlan');

/** A chunk's vertex grid, 2.5 m apart as the terrain builds it. */
const grid = (minX: number, minZ: number, size = 160) => {
  const points: [number, number][] = [];
  for (let x = minX; x <= minX + size; x += 2.5) for (let z = minZ; z <= minZ + size; z += 2.5) points.push([x, z]);
  return points;
};

describe('continent height cost', () => {
  beforeEach(() => { calls.city = 0; });

  it('never asks for the city height more than 100 m out, where its weight is zero', () => {
    for (const [x, z] of grid(CITY_BOUNDS.maxX + 101, 0)) continentHeight(x, z);
    expect(calls.city).toBe(0);
  });

  it('asks once per edge point for a chunk beside the city, however many vertices share it', () => {
    const points = grid(CITY_BOUNDS.maxX + .5, 40);
    for (const [x, z] of points) continentHeight(x, z);
    const edgePoints = new Set(points.map(([, z]) => z)).size;
    expect(calls.city).toBeLessThanOrEqual(edgePoints);
    calls.city = 0;
    for (const [x, z] of points) continentHeight(x, z);
    expect(calls.city).toBe(0);
  });
});
