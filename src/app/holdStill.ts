/**
 * Keeps the browser's own long-press behaviour out of the game. A long press on a phone, or a held
 * mouse button, would otherwise select text, open the context menu or start dragging an image, and
 * the game would lose the pointer it was tracking until the player let go and tapped again.
 * Form fields keep their usual behaviour.
 */
const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

export function holdStill(target: Pick<Document, 'addEventListener' | 'removeEventListener'> = document): () => void {
  const stop = (event: Event) => {
    const node = event.target as Element | null;
    if (node && typeof node.closest === 'function' && node.closest(EDITABLE)) return;
    event.preventDefault();
  };
  const kinds = ['contextmenu', 'selectstart', 'dragstart'] as const;
  for (const kind of kinds) target.addEventListener(kind, stop);
  return () => { for (const kind of kinds) target.removeEventListener(kind, stop); };
}
