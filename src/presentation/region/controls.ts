/** A control in a game's help: the keys or buttons that do it, and what it does. */
export interface Control { readonly keys: readonly string[]; readonly does: string; readonly hold?: boolean }
/** A pad's face buttons, drawn round; anything else is a keycap or a word. */
export const isFaceButton = (key: string): boolean => /^[ABXY✕○□△×]$/.test(key);
