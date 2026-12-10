import { meadowHeight } from '../region/meadow';

/**
 * A wooden jetty out from the cove's fishing shelter (the bench and mooring posts at z -188) into the sea to
 * the west. Its deck is level; you fish from the far end, looking out to sea.
 */
export const JETTY = { fromX: -70, toX: -84, z: -188, halfWidth: 1.3 } as const;
/** The deck's top: a step up from the shore where it starts. */
export const JETTY_DECK_Y = Math.round((meadowHeight(JETTY.fromX, JETTY.z) + .45) * 100) / 100;

export function onJetty(x: number, z: number): boolean {
  return x <= JETTY.fromX + .5 && x >= JETTY.toX && Math.abs(z - JETTY.z) <= JETTY.halfWidth;
}
/** Where you stand to fish, and which way you face: west, out to sea. */
export const FISHING_SPOT = { x: JETTY.toX + 1.2, z: JETTY.z } as const;
export const FISHING_FACING = { x: -1, z: 0 } as const;
export const nearFishingSpot = (x: number, z: number) => Math.hypot(x - FISHING_SPOT.x, z - FISHING_SPOT.z) < 2.4;
