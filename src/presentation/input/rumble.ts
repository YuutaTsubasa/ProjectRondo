import { deviceInput } from './deviceInput';

/** Shakes the pad in use; does nothing for other devices or pads without motors. `strength` is 0 to 1. */
export function rumble(strength: number, milliseconds: number): void {
  if (deviceInput.getState().device !== 'gamepad') return;
  try {
    for (const pad of navigator.getGamepads?.() ?? []) pad?.vibrationActuator?.playEffect('dual-rumble', { duration: milliseconds, strongMagnitude: strength, weakMagnitude: strength * .7 })?.catch(() => {});
  } catch { /* unsupported embedding */ }
}
