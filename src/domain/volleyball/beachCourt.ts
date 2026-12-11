import { meadowHeight } from '../region/meadow';
import { COURT, PX_PER_METRE } from './beachMatch';

/**
 * The sand court on the meadow's beach, south of the city with its far end towards it. The near side (0) is to
 * the south, so its player looks north at the white city over the net.
 */
export const BEACH_COURT = { x: -66, z: -150 } as const;
/** Half the court's length and width, in metres; the sand bed reaches further. */
export const COURT_HALF = { along: COURT.net / PX_PER_METRE, across: COURT.lateral / PX_PER_METRE } as const;
const BED = { along: COURT_HALF.along + 3, across: COURT_HALF.across + 3 } as const;

/** Whether a point is on the court's sand bed, with `margin` metres more. */
export function onBeachCourt(x: number, z: number, margin = 0): boolean {
  return Math.abs(x - BEACH_COURT.x) <= BED.across + margin && Math.abs(z - BEACH_COURT.z) <= BED.along + margin;
}
/** The bed's corners, x then z. */
export const COURT_BED = { minX: BEACH_COURT.x - BED.across, maxX: BEACH_COURT.x + BED.across, minZ: BEACH_COURT.z - BED.along, maxZ: BEACH_COURT.z + BED.along } as const;

/** The level sand top: just above the highest ground under the bed. */
export const COURT_FLOOR = (() => {
  let top = -Infinity;
  for (let x = COURT_BED.minX; x <= COURT_BED.maxX; x += 1) for (let z = COURT_BED.minZ; z <= COURT_BED.maxZ; z += 1) top = Math.max(top, meadowHeight(x, z));
  return top + .12;
})();

/** Where to stand to start a game: behind the near baseline. */
export const COURT_ENTRY = { x: BEACH_COURT.x + COURT_HALF.across + 1.5, z: BEACH_COURT.z - COURT_HALF.along - 1.5 } as const;
export const nearBeachCourt = (x: number, z: number) => Math.hypot(x - COURT_ENTRY.x, z - COURT_ENTRY.z) < 3.2;

/** A point of the match (along and across in px, height above the sand in px) in the world. */
export function courtToWorld(a: number, l: number, height: number): { x: number; y: number; z: number } {
  // The scene is right-handed: facing north (+z), right is -x.
  return { x: BEACH_COURT.x - l / PX_PER_METRE, y: COURT_FLOOR + height / PX_PER_METRE, z: BEACH_COURT.z + (a - COURT.net) / PX_PER_METRE };
}
