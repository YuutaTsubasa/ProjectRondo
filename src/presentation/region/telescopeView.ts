import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { OVERLOOK_Y, TELESCOPES, startAim, turnAim, zoomAim } from '../../domain/city/telescopes';
import type { CameraView } from '../babylon/followCamera';
import { deviceInput } from '../input/deviceInput';

const NAKED_EYE_FOV = .8, SMOOTHING = 9;
/** Radians a second that a held key or the left stick turns an unmagnified view. */
const KEY_TURN = .9;
/** Past the lens, over the railing. */
const EYE = { forward: .9, up: 1.6 };
const KEYS: Readonly<Record<string, readonly [right: number, up: number]>> = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };

/** Looks through one of the overlook's telescopes, starting from the naked eye's field of view. */
export function createTelescopeView(telescope: number): CameraView & { dispose(): void } {
  const [x, z, yaw] = TELESCOPES[telescope], eye = new Vector3(x + Math.sin(yaw) * EYE.forward, OVERLOOK_Y + EYE.up, z + Math.cos(yaw) * EYE.forward);
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, held = new Set<string>();
  let aim = startAim(telescope), zoom = calm ? aim.zoom : 1;
  const keydown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (!(key in KEYS) || event.ctrlKey || event.metaKey || event.altKey || !deviceInput.getState().view) return;
    event.preventDefault(); held.add(key);
  };
  const keyup = (event: KeyboardEvent) => { held.delete(event.key.toLowerCase()); }, release = () => held.clear();
  window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', release);
  return {
    turn(right, up) { aim = turnAim(telescope, aim, right, up); },
    zoom(factor) { aim = zoomAim(aim, factor); },
    place(camera, dt) {
      const stick = deviceInput.axis();
      let right = stick.x, up = stick.y;
      for (const key of held) { right += KEYS[key][0]; up += KEYS[key][1]; }
      if (right || up) aim = turnAim(telescope, aim, right * KEY_TURN * dt, up * KEY_TURN * dt);
      zoom += (aim.zoom - zoom) * (1 - Math.exp(-SMOOTHING * dt));
      camera.fov = NAKED_EYE_FOV / zoom;
      // Nothing is close, and a far near plane keeps distant walls from flickering once magnified.
      camera.minZ = 2;
      camera.position.copyFrom(eye);
      camera.setTarget(eye.add(new Vector3(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), Math.cos(aim.yaw) * Math.cos(aim.pitch))));
    },
    dispose() { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', release); },
  };
}
