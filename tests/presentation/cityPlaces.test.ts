import { expect, it } from 'vitest';
import { BOLLARDS, CAFES, CARGO, FLAGS, FLOWER_BEDS, FOUNTAIN, OVERLOOK_BENCHES, OVERLOOK_CYPRESSES, OVERLOOK_LAMPS, OVERLOOK_TREES, PIGEONS, ROTUNDA, SPRING, STREET_LAMPS, STREET_TREES, isClear } from '../../src/presentation/city/cityPlaces';
import { CITY_MARKERS, CITY_ROUTES } from '../../src/domain/city/cityPlan';
import { TELESCOPES } from '../../src/domain/city/telescopes';

it('stands the street furniture on level ground, clear of buildings, slopes and hosts', () => {
  for (const [room, places] of [[.35, STREET_LAMPS], [1.35, STREET_TREES], [1.45, CAFES], [.5, CARGO], [.3, BOLLARDS], [3.3, [FOUNTAIN]], [1, PIGEONS]] as const)
    for (const [x, z] of places) expect(isClear(x, z, room), `${x}, ${z}`).toBe(true);
  expect(isClear(CITY_MARKERS[0].x, CITY_MARKERS[0].z, .3)).toBe(false);
});
it('lights every outer street', () => { expect(STREET_LAMPS.length).toBeGreaterThan(18); expect(STREET_TREES.length).toBeGreaterThan(5); expect(BOLLARDS.length).toBeGreaterThan(5); });
it('furnishes the overlook clear of its edge and of the way through', () => {
  const way = CITY_ROUTES.loop, distance = (x: number, z: number) => Math.min(...way.slice(1).map(([bx, bz], i) => { const [ax, az] = way[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
  for (const [room, places] of [[Math.max(...FLOWER_BEDS.map(bed => bed.outer)), [ROTUNDA]], [1.1, OVERLOOK_BENCHES], [.35, OVERLOOK_LAMPS], [.8, OVERLOOK_CYPRESSES], [1.35, OVERLOOK_TREES], [.4, FLAGS], [.4, TELESCOPES], [1.4, [[-17.5, 308]]], [1.45, CAFES.slice(-2)]] as const) for (const [x, z] of places) {
    expect(isClear(x, z, room), `${x}, ${z}`).toBe(true); expect(distance(x, z) - room, `${x}, ${z}`).toBeGreaterThan(1.5);
  }
  // The spring's wall and basin are no circle: check their ends.
  for (const [u, v] of [[-3.7, .85], [3.7, .85], [0, -3.2]]) expect(isClear(SPRING[0] + u, SPRING[1] + v, .2), `spring ${u}, ${v}`).toBe(true);
});
