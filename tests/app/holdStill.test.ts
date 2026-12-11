import { describe, expect, it } from 'vitest';
import { holdStill } from '../../src/app/holdStill';

/** A stand-in for document that records its listeners. */
function fakeDocument() {
  const listeners = new Map<string, (event: Event) => void>();
  return {
    listeners,
    addEventListener: (kind: string, listener: (event: Event) => void) => { listeners.set(kind, listener); },
    removeEventListener: (kind: string) => { listeners.delete(kind); },
  };
}
const eventOn = (editable: boolean) => ({
  defaultPrevented: false,
  target: { closest: () => (editable ? {} : null) },
  preventDefault() { this.defaultPrevented = true; },
});

describe('holding still under a long press', () => {
  it('stops the context menu, text selection and dragging, but not in a form field, and lets go cleanly', () => {
    const target = fakeDocument();
    const release = holdStill(target as never);
    expect([...target.listeners.keys()].sort()).toEqual(['contextmenu', 'dragstart', 'selectstart']);
    for (const listener of target.listeners.values()) {
      const onGame = eventOn(false), onField = eventOn(true);
      listener(onGame as never); listener(onField as never);
      expect(onGame.defaultPrevented).toBe(true);
      expect(onField.defaultPrevented).toBe(false);
    }
    release();
    expect(target.listeners.size).toBe(0);
  });
});
