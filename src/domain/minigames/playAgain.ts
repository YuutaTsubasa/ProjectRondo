/**
 * How long a result stands before a key or a pad button may start the next game. Those are the buttons the game
 * itself was played with, so without this the last frantic press skipped the result. The card's own button is
 * never held back.
 */
export const RESULT_HOLD = 0.8;

export interface PlayAgainGate {
  /** The game has ended and its result is up. */
  ended(): void;
  /** Whether a key or pad button may start the next game now. */
  open(): boolean;
}

/** `now` is in seconds. */
export function createPlayAgainGate(now: () => number = () => performance.now() / 1000): PlayAgainGate {
  let since: number | null = null;
  return { ended() { since = now(); }, open: () => since !== null && now() - since >= RESULT_HOLD };
}
