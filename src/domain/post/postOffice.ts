import type { RegionPoint } from '../region/regionObjectives';

/**
 * 白石郵政 keeps the corner shop at the top of South Street, on its west side, where the street comes up into the
 * lower town below Tower Square: everyone walking in from the gate passes its windows.
 */
export const POST_OFFICE_NAME = '白石郵政';
/**
 * The shop's front step, where the counter is, on the lower town's paving (y 6). `cityDressing` puts a shop model
 * at the north end of the third lot's street side; this is the door point it reports for that shop.
 */
export const POST_OFFICE = { x: 1.31, y: 6, z: 22.33 } as const;
/** Unit direction from the shop front to the street, in X/Z: east, square to the lot's side from (6, -2) to (2, 26). */
export const POST_FRONT = { x: -28 / Math.hypot(28, 4), z: -4 / Math.hypot(28, 4) } as const;
/** The counter is served within this many metres of the step. */
const COUNTER_REACH = 2.4;
/** Interaction keeps to the street's own level: a flyover or a roof does not reach the counter. */
const COUNTER_HEIGHT_REACH = 1.6;
/** The capsule's centre stands this far above the ground under it. */
const CAPSULE_LIFT = 1.2;

export function nearPostCounter(position: RegionPoint): boolean {
  return Math.hypot(position.x - POST_OFFICE.x, position.z - POST_OFFICE.z) <= COUNTER_REACH
    && Math.abs(position.y - CAPSULE_LIFT - POST_OFFICE.y) <= COUNTER_HEIGHT_REACH;
}
