import type { RegionPoint } from '../region/regionObjectives';

/** 白石郵政 keeps the shop just inside the gate, on South Street's west side: the first door on the left coming in. */
export const POST_OFFICE_NAME = '白石郵政';
/**
 * The shop's front step, where the counter is, on the quay's paving (y 2). `cityDressing` puts the shop model on
 * the first lot's street side; this is the door point it reports for that shop.
 */
export const POST_OFFICE = { x: 7.6, y: 2, z: -31.5 } as const;
/** Unit direction from the shop front to the street, in X/Z: east, across South Street. */
export const POST_FRONT = { x: -26 / Math.hypot(26, 2), z: -2 / Math.hypot(26, 2) } as const;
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
