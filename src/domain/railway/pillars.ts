import { CITY_DECKS, deckHeight } from '../city/cityPlan';
import { nearestRoad } from '../continent/continent';
import { REGION_TRAILS } from '../region/regionLayout';
import { STATIONS, STATION_AT, linePoint, wrap } from './islandLine';
import { PLATFORM, stairLength } from './stationPlan';

/** Metres between the pillars that carry the beams, at the most. */
export const PILLAR_GAP = 36;
/** What a pillar must not stand on: a road, a trail, or a deck people walk along. */
export function pillarBlocked(x: number, z: number): boolean {
  if (nearestRoad(x, z).distance < 6 || CITY_DECKS.some(deck => deckHeight(deck, x, z, 1.5) !== null)) return true;
  return REGION_TRAILS.some(trail => trail.some(([bx, bz], i) => {
    if (!i) return false;
    const [ax, az] = trail[i - 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < 4;
  }));
}
/** Half way across a portal, to the middle of its legs: past both tracks and the cars on them. */
export const PORTAL_HALF = 9;
export interface Pillar { /** Metres along the line. */ readonly at: number; /** Two legs astride the tracks, where a single one between them would stand on a road. */ readonly portal: boolean }
/** Where a pillar's feet are. */
export function pillarFeet({ at, portal }: Pillar): { readonly x: number; readonly z: number }[] {
  const p = linePoint(at);
  return (portal ? [-PORTAL_HALF, PORTAL_HALF] : [0]).map(d => ({ x: p.x + d * Math.cos(p.yaw), z: p.z - d * Math.sin(p.yaw) }));
}
const stands = (pillar: Pillar): boolean => pillarFeet(pillar).every(foot => !pillarBlocked(foot.x, foot.z));
/** Evenly between the stations, moved a little off anything in the way. */
export const PILLARS: readonly Pillar[] = STATIONS.flatMap((_, i) => {
  // The stations' own frames carry the beams over the platforms and the stairs.
  const reach = (k: number, way: 1 | -1) => PLATFORM.halfLength + (STATIONS[k].stairs === way ? stairLength(STATIONS[k]) + 4 : 8);
  const next = (i + 1) % STATIONS.length, start = STATION_AT[i] + reach(i, 1), length = wrap(STATION_AT[next] - STATION_AT[i]) - reach(i, 1) - reach(next, -1), count = Math.ceil(length / PILLAR_GAP);
  return Array.from({ length: count + 1 }, (__, k): Pillar => {
    const s = start + length * k / count;
    for (const portal of [false, true]) for (let move = 0; move <= 14; move++) for (const way of [1, -1]) { const pillar = { at: wrap(s + move * way), portal }; if (stands(pillar)) return pillar; }
    return { at: wrap(s), portal: true };
  });
}).sort((a, b) => a.at - b.at);
