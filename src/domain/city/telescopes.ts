/** The overlook's ground, which the telescopes stand on. */
export const OVERLOOK_Y = 46;
/** The overlook's telescopes; `yaw` points along (sin yaw, cos yaw) in world X/Z. Two face the harbour, one the sea. */
export const TELESCOPES: readonly (readonly [x: number, z: number, yaw: number])[] = [[-42, 307.3, Math.PI], [-50, 307.3, Math.PI], [-66.8, 321, -Math.PI / 2]];
const REACH = 2.2;

/** The telescope a player standing here can use, by its place in TELESCOPES. */
export function nearbyTelescope({ x, y, z }: { x: number; y: number; z: number }): number | undefined {
  if (!(Math.abs(y - OVERLOOK_Y - 1.2) < .8)) return undefined;
  const at = TELESCOPES.findIndex(([tx, tz]) => Math.hypot(tx - x, tz - z) <= REACH);
  return at < 0 ? undefined : at;
}

export const TELESCOPE_ZOOM = { min: 2.5, start: 4, max: 14 } as const;
/** How far a telescope turns to either side, and down and up. */
export const TELESCOPE_TURN = { side: 1.1, down: -.6, up: .3 } as const;
/** Angles in radians: `yaw` as in TELESCOPES, `pitch` upwards. */
export interface TelescopeAim { readonly yaw: number; readonly pitch: number; readonly zoom: number }
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function startAim(telescope: number): TelescopeAim {
  const [, , yaw] = TELESCOPES[telescope];
  // Down at the harbour, or at the sails out to sea, a little below the horizon.
  return { yaw, pitch: -.2, zoom: TELESCOPE_ZOOM.start };
}
/** Turns `right` and `up` by what an unmagnified view would; the closer the view, the finer the turn. */
export function turnAim(telescope: number, aim: TelescopeAim, right: number, up: number): TelescopeAim {
  const [, , middle] = TELESCOPES[telescope], fine = 1.6 / aim.zoom;
  return { ...aim, yaw: clamp(aim.yaw - right * fine, middle - TELESCOPE_TURN.side, middle + TELESCOPE_TURN.side), pitch: clamp(aim.pitch + up * fine, TELESCOPE_TURN.down, TELESCOPE_TURN.up) };
}
export const zoomAim = (aim: TelescopeAim, factor: number): TelescopeAim => ({ ...aim, zoom: clamp(aim.zoom * factor, TELESCOPE_ZOOM.min, TELESCOPE_ZOOM.max) });
