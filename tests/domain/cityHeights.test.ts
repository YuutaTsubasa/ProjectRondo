import { expect, it } from 'vitest';
import { CITY_BOUNDS, CITY_DECKS, CITY_LOTS, CITY_TERRACES, cityTerrainHeight, citySurfaceHeight, deckHeight, insideOutline, onCityLot, terraceHeight, type CityDeck } from '../../src/domain/city/cityPlan';

/** The deck height worked out in full, without first asking whether the point is anywhere near. */
function slowDeckHeight(deck: CityDeck, x: number, z: number, margin: number): number | null {
  let best = deck.half + margin, height: number | null = null;
  for (let i = 1; i < deck.line.length; i++) {
    const [ax, az, ay] = deck.line[i - 1], [bx, bz, by] = deck.line[i], dx = bx - ax, dz = bz - az;
    const along = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    if ((i === 1 && along < 0) || (i === deck.line.length - 1 && along > 1)) continue;
    const t = Math.max(0, Math.min(1, along)), distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (distance <= best) { best = distance; height = ay + (by - ay) * t; }
  }
  return height;
}
const highest = (heights: readonly (number | null)[]) => heights.reduce<number | null>((best, y) => y !== null && (best === null || y > best) ? y : best, null);
/** A grid over the whole city, and every corner of its plan with a step to each side. */
const points: (readonly [number, number])[] = [];
for (let x = CITY_BOUNDS.minX; x <= CITY_BOUNDS.maxX; x += 4.7) for (let z = CITY_BOUNDS.minZ; z <= CITY_BOUNDS.maxZ; z += 4.3) points.push([x, z]);
for (const [x, z] of [...CITY_TERRACES, ...CITY_LOTS].flatMap(t => t.outline)) for (const d of [-.01, 0, .01]) points.push([x + d, z], [x, z + d]);

it('finds the same terraces, buildings and decks as looking at every one', () => {
  const wrong: string[] = [];
  for (const [x, z] of points) {
    const terraces = CITY_TERRACES.filter(t => insideOutline(x, z, t.outline)).map(t => t.y);
    if (terraceHeight(x, z) !== highest(terraces)) wrong.push(`terrace ${x},${z}`);
    if (onCityLot(x, z) !== CITY_LOTS.some(lot => insideOutline(x, z, lot.outline))) wrong.push(`lot ${x},${z}`);
    for (const deck of CITY_DECKS) for (const margin of [0, 1.5]) if (deckHeight(deck, x, z, margin) !== slowDeckHeight(deck, x, z, margin)) wrong.push(`${deck.id} ${x},${z}`);
    for (const ceiling of [4, 13, 200]) {
      const known = [cityTerrainHeight(x, z), ...terraces, ...CITY_DECKS.map(d => slowDeckHeight(d, x, z, 0))].filter(y => y !== null && y <= ceiling);
      if (citySurfaceHeight(x, z, ceiling) !== highest(known)) wrong.push(`surface ${x},${z} under ${ceiling}`);
    }
  }
  expect(wrong).toEqual([]);
});
