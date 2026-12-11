import { expect, it } from 'vitest';
import { OVERLOOK_Y, TELESCOPES, TELESCOPE_TURN, TELESCOPE_ZOOM, nearbyTelescope, startAim, turnAim, zoomAim } from '../../src/domain/city/telescopes';
import { citySurfaceHeight } from '../../src/domain/city/cityPlan';

it('stands every telescope on the overlook and offers it only to someone beside it on the ground', () => {
  TELESCOPES.forEach(([x, z, yaw], i) => {
    expect(citySurfaceHeight(x, z, Infinity)).toBeCloseTo(OVERLOOK_Y, 5);
    const behind = { x: x - Math.sin(yaw) * 1.5, y: OVERLOOK_Y + 1.2, z: z - Math.cos(yaw) * 1.5 };
    expect(nearbyTelescope(behind)).toBe(i);
    expect(nearbyTelescope({ ...behind, y: OVERLOOK_Y + 4 })).toBeUndefined();
    expect(nearbyTelescope({ x: x - Math.sin(yaw) * 3, y: OVERLOOK_Y + 1.2, z: z - Math.cos(yaw) * 3 })).toBeUndefined();
  });
  expect(nearbyTelescope({ x: NaN, y: OVERLOOK_Y + 1.2, z: 307 })).toBeUndefined();
});
it('turns within its mount and magnifies within its lenses', () => {
  const start = startAim(0);
  expect(start).toEqual({ yaw: Math.PI, pitch: -.2, zoom: TELESCOPE_ZOOM.start });
  // The closer the view, the finer a turn of the same size.
  expect(Math.abs(turnAim(0, zoomAim(start, 2), 1e-3, 0).yaw - start.yaw)).toBeCloseTo(Math.abs(turnAim(0, start, 1e-3, 0).yaw - start.yaw) / 2, 9);
  // Facing south (-Z) with +Y up, right is +X.
  expect(Math.sin(turnAim(0, start, .1, 0).yaw)).toBeGreaterThan(0);
  expect(turnAim(0, start, 99, 99)).toEqual({ ...start, yaw: Math.PI - TELESCOPE_TURN.side, pitch: TELESCOPE_TURN.up });
  expect(turnAim(0, start, -99, -99)).toEqual({ ...start, yaw: Math.PI + TELESCOPE_TURN.side, pitch: TELESCOPE_TURN.down });
  expect(zoomAim(start, 100).zoom).toBe(TELESCOPE_ZOOM.max);
  expect(zoomAim(start, .01).zoom).toBe(TELESCOPE_ZOOM.min);
});
