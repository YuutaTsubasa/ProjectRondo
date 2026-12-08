import { expect, it } from 'vitest';
import { BOLLARDS, CAFES, CARGO, FOUNTAIN, PIGEONS, STREET_LAMPS, STREET_TREES, isClear } from '../../src/presentation/city/cityPlaces';
import { CITY_MARKERS } from '../../src/domain/city/cityPlan';

it('stands the street furniture on level ground, clear of buildings, slopes and hosts', () => {
  for (const [room, places] of [[.35, STREET_LAMPS], [1.35, STREET_TREES], [1.45, CAFES], [.5, CARGO], [.3, BOLLARDS], [3.3, [FOUNTAIN]], [1, PIGEONS]] as const)
    for (const [x, z] of places) expect(isClear(x, z, room), `${x}, ${z}`).toBe(true);
  expect(isClear(CITY_MARKERS[0].x, CITY_MARKERS[0].z, .3)).toBe(false);
});
it('lights every outer street', () => { expect(STREET_LAMPS.length).toBeGreaterThan(18); expect(STREET_TREES.length).toBeGreaterThan(5); expect(BOLLARDS.length).toBeGreaterThan(5); });
