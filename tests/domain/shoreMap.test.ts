import { expect, it } from 'vitest';
import { createShoreMap, SHORE_REACH } from '../../src/domain/region/shoreMap';

it('measures the distance to quays, breakwaters and the field coast', () => {
  const { data, width, height, area } = createShoreMap();
  const at = (x: number, z: number) => data[Math.floor((z - area[1]) / area[3] * height) * width + Math.floor((x - area[0]) / area[2] * width)] / 255 * SHORE_REACH;
  expect(at(-40, 80)).toBe(0); // quay
  expect(at(-114, 8)).toBe(0); // south breakwater
  expect(at(-60, -180)).toBe(0); // cove
  // The quay wall stands at x = -46, so this is ten metres out.
  expect(at(-56, 90)).toBeGreaterThan(8.5); expect(at(-56, 90)).toBeLessThan(11);
  expect(at(-195, -150)).toBe(SHORE_REACH);
});
