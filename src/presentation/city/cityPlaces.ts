import { CITY_CLIFFS, CITY_DECKS, CITY_LOTS, CITY_MARKERS, CITY_STREETS, CITY_TERRACES, circle, cityTerrainHeight, deckHeight, insideOutline, type PlanPoint } from '../../domain/city/cityPlan';

const terraceAt = (x: number, z: number) => Math.max(-Infinity, ...CITY_TERRACES.filter(t => insideOutline(x, z, t.outline)).map(t => t.y));
/** Whether something `room` metres in radius can stand here: level ground, no building, slope or stage host. */
export function isClear(x: number, z: number, room: number): boolean {
  const y = terraceAt(x, z);
  return y > -Infinity && [[x, z] as const, ...circle(x, z, room, 8)].every(([px, pz]) => terraceAt(px, pz) === y && !CITY_LOTS.some(lot => insideOutline(px, pz, lot.outline)) && !CITY_DECKS.some(deck => deckHeight(deck, px, pz) !== null))
    && CITY_MARKERS.every(m => Math.hypot(m.x - x, m.z - z) > room + 2.5);
}
const onStreet = (x: number, z: number) => CITY_STREETS.some(({ line, half }) => line.some(([bx, bz], i) => {
  if (!i) return false;
  const [ax, az] = line[i - 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) < half;
}));
/** Places every `every` metres along both sides of a street, `out` metres from its edge, wherever there is room. */
export function streetside({ line, half }: (typeof CITY_STREETS)[number], first: number, every: number, out: number, room: number): PlanPoint[] {
  const places: PlanPoint[] = [];
  let next = first, side = 1;
  for (let i = 1, start = 0; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length;
    for (; next < start + length; next += every, side = -side) for (const way of [side, -side]) {
      const s = next - start, x = ax + dx * s - dz * way * (half + out), z = az + dz * s + dx * way * (half + out);
      if (isClear(x, z, room) && !onStreet(x, z)) { places.push([x, z]); break; }
    }
    start += length;
  }
  return places;
}
/** The streets beyond South Street and Tower Square, whose furniture is placed by hand. */
const OUTER = [CITY_STREETS[2], ...CITY_STREETS.slice(4)];
export const STREET_LAMPS: readonly PlanPoint[] = OUTER.flatMap(street => streetside(street, 8, 18, .5, .35));
export const STREET_TREES: readonly PlanPoint[] = CITY_STREETS.slice(4).flatMap(street => streetside(street, 17, 18, 2, 1.35));
/** Café tables with a parasol. */
export const CAFES: readonly PlanPoint[] = [[-19.5, 25.5], [-22.3, 28.6], [-18.6, 29.6], [7.5, 33], [10.8, 35.6], [94, 107], [97.5, 110.5], [69, 131], [66, 128], [-13.2, 314], [-17.4, 313]];
export const FOUNTAIN: PlanPoint = [82, 120];
/** Crates and barrels on the quay, between the road and the water. */
export const CARGO: readonly PlanPoint[] = [[-44.9, 57], [-44.9, 78], [-44.9, 95], [-44.9, 116]];
/** Mooring posts along the quay's edge. */
export const BOLLARDS: readonly PlanPoint[] = Array.from({ length: 13 }, (_, i): PlanPoint => [-45.5, 54 + i * 5.6]).filter(([x, z]) => isClear(x, z, .3) && CARGO.every(c => Math.abs(c[1] - z) > 2.2));
/** The north overlook: a round temple in the middle, benches and telescopes along the harbour side and the sea side. */
export const ROTUNDA: PlanPoint = [-46, 321];
/** The middle of the wall the aqueduct's spring runs from. */
export const SPRING: PlanPoint = [-22, 335.2];
/** Curved beds round the temple, as angles from its middle. */
export const FLOWER_BEDS = [1, 3, 5, 7].map(i => ({ angle: i * Math.PI / 4, half: .42, inner: 6.9, outer: 8.1 }));
export const TELESCOPES: readonly (readonly [x: number, z: number, yaw: number])[] = [[-42, 307.3, Math.PI], [-50, 307.3, Math.PI], [-66.8, 321, -Math.PI / 2]];
export const FLAGS: readonly PlanPoint[] = [[-63.5, 308.5], [-66.6, 333.2]];
export const OVERLOOK_BENCHES: readonly (readonly [x: number, z: number, yaw: number])[] = [[-38, 309.6, Math.PI], [-46, 309.6, Math.PI], [-54, 309.6, Math.PI], [-64.2, 316.5, -Math.PI / 2], [-64.4, 325.5, -Math.PI / 2]];
export const OVERLOOK_LAMPS: readonly PlanPoint[] = [[-33.5, 307.6], [-58.5, 307.6], [-61.5, 333.5], [-36, 334.5], [-11, 334], [-11.5, 309]];
export const OVERLOOK_CYPRESSES: readonly PlanPoint[] = [[-41, 334.6], [-46, 334.6], [-51, 334.6], [-56, 334.6], [-28.5, 334.6], [-15.5, 334.6]];
export const OVERLOOK_TREES: readonly PlanPoint[] = [[-34.5, 328.5], [-57.5, 328.5], [-57.5, 313.5]];
/** Where pigeons gather. */
export const PIGEONS: readonly PlanPoint[] = [[-5, 42], [-19, 51], [82, 111], [-45, 28], [-34, 314]];
/** Trees on the hills round the city, in loose groups, clear of everything built: x, z and size. */
export function hillTrees(): (readonly [x: number, z: number, size: number])[] {
  const trees: [number, number, number][] = [], free = (x: number, z: number) => !CITY_TERRACES.some(t => insideOutline(x, z, t.outline)) && !CITY_CLIFFS.some(c => insideOutline(x, z, c.foot));
  for (let i = 0, n = 0; i < 900 && trees.length < 110; i++) {
    // A low-discrepancy scatter; every tree brings a few neighbours.
    if (i % 5 === 0) n++;
    const x = -90 + (n * .7548777 % 1) * 285 + Math.sin(i * 12.9) * 9 * (i % 5 ? 1 : 0), z = -50 + (n * .5698403 % 1) * 435 + Math.cos(i * 7.3) * 9 * (i % 5 ? 1 : 0), y = cityTerrainHeight(x, z);
    if (y < 1.5 || !circle(x, z, 4.5, 8).every(([px, pz]) => free(px, pz) && Math.abs(cityTerrainHeight(px, pz) - y) < 2.4) || CITY_DECKS.some(d => deckHeight(d, x, z, 4.5) !== null)) continue;
    if (trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 3.4)) continue;
    trees.push([x, z, .8 + (i * .618 % 1) * .6]);
  }
  return trees;
}
