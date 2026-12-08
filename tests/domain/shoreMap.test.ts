import { expect, it } from 'vitest';
import { createFootingMap, createShoreMap, SHORE_REACH } from '../../src/domain/region/shoreMap';

it('measures the distance to quays, breakwaters and the field coast', () => {
  const { data, width, height, area } = createShoreMap();
  const at = (x: number, z: number) => data[Math.floor((z - area[1]) / area[3] * height) * width + Math.floor((x - area[0]) / area[2] * width)] / 255 * SHORE_REACH;
  expect(at(-40, 80)).toBe(0); // quay
  expect(at(-114, 8)).toBe(0); // south breakwater
  expect(at(-60, -180)).toBe(0); // cove
  // The quay wall stands at x = -46, so this is ten metres out.
  expect(at(-56, 90)).toBeGreaterThan(8.5); expect(at(-56, 90)).toBeLessThan(11);
  expect(at(-195, -150)).toBe(SHORE_REACH);
  // The sea repeats the map's edge beyond it.
  expect(at(-30.5, 100)).toBe(SHORE_REACH); expect(at(-60, -299.5)).toBe(SHORE_REACH); expect(at(-60, 419.5)).toBe(SHORE_REACH);
});

it('measures the distance to turned piers, and is open water at its edge', () => {
  const { data, width, height, area } = createFootingMap([{ x: 100, z: -50, width: 20, depth: 4, turn: Math.PI / 2 }, { x: 160, z: -50, width: 2, depth: 2, turn: 0 }]);
  const at = (x: number, z: number) => data[Math.floor(z - area[1]) * width + Math.floor(x - area[0])] / 255 * SHORE_REACH;
  // A quarter turn lays its width along Z.
  expect(at(100, -42)).toBe(0); expect(at(108, -50)).toBeGreaterThan(5); expect(at(108, -50)).toBeLessThan(7);
  expect(at(160, -50)).toBe(0);
  expect(Array.from({ length: width }, (_, x) => [data[x], data[(height - 1) * width + x]]).flat().every(value => value === 255)).toBe(true);
  expect(Array.from({ length: height }, (_, z) => [data[z * width], data[z * width + width - 1]]).flat().every(value => value === 255)).toBe(true);
});
