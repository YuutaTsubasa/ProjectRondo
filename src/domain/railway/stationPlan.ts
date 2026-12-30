import { STATIONS, type Station } from './islandLine';
import { CARS_PER_TRAIN, CAR_SPACING, DOORS } from './railCar';

/**
 * A station of 環島線, in its own axes: +Z the way the inner loop leaves, +X to its left, heights those of the world. One
 * platform between the two tracks serves both loops, and stairs go down from one end of it to the ground.
 */
export const PLATFORM = { halfLength: 19, halfWidth: 3.8 } as const;
export const STAIRS = { halfWidth: 1.9, /** Metres down per metre along. */ slope: .56 } as const;
/** The ground at the foot of each station's stairs. */
export const STAIR_FOOT: Readonly<Record<Station['id'], number>> = { 'white-city': -.1, 'ice-town': 24, oasis: 2.85, 'hot-spring': 17, 'fairy-village': 7.75 };
export const stairLength = (station: Station): number => (station.floor - STAIR_FOOT[station.id]) / STAIRS.slope;
/** Along the platform, the middle of every car door: the same on both sides. */
export const GATES: readonly number[] = Array.from({ length: CARS_PER_TRAIN }, (_, car) => DOORS.map(z => CAR_SPACING * ((CARS_PER_TRAIN - 1) / 2 - car) + z)).flat().sort((a, b) => a - b);

export const toStation = (station: Station, p: { readonly x: number; readonly z: number }) => {
  const dx = p.x - station.x, dz = p.z - station.z, sin = Math.sin(station.yaw), cos = Math.cos(station.yaw);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
};
export const fromStation = (station: Station, x: number, z: number) => {
  const sin = Math.sin(station.yaw), cos = Math.cos(station.yaw);
  return { x: station.x + x * cos + z * sin, z: station.z - x * sin + z * cos };
};
/** The foot of the stairs, a step out onto the ground. */
export const stationFoot = (station: Station) => fromStation(station, 0, station.stairs * (PLATFORM.halfLength + stairLength(station) + 1.5));
/** The station whose platform or stairs this is on; `y` is at the feet. */
export function stationHere(p: { readonly x: number; readonly y: number; readonly z: number }): number | null {
  for (const [i, s] of STATIONS.entries()) {
    if (Math.hypot(p.x - s.x, p.z - s.z) > 60) continue;
    const at = toStation(s, p), past = at.z * s.stairs - PLATFORM.halfLength;
    if (Math.abs(at.x) > PLATFORM.halfWidth + .6 || at.z * s.stairs < -PLATFORM.halfLength - .5 || past > stairLength(s)) continue;
    if (p.y > s.floor - Math.max(0, past) * STAIRS.slope - .7) return i;
  }
  return null;
}
