import type { Device } from '../input/deviceInput';

/** A control in a game's help: the keys or buttons that do it, and what it does. */
export interface Control { readonly keys: readonly string[]; readonly does: string; readonly hold?: boolean }
/** A pad's face button, drawn round. Only on a pad: the keyboard has an A and an X of its own. */
export const isFaceButton = (key: string, device: Device): boolean => device === 'gamepad' && /^[ABXY✕○□△×]$/.test(key);
