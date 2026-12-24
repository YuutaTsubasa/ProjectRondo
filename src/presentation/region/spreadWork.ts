/**
 * Work cut into small steps, so it can be spread over many frames: a generator that yields wherever it may be put
 * down for now. Its steps should be well under a millisecond or two, as a step once begun is not cut short.
 */
export type Steps<Result = void> = Generator<void, Result, void>;

/** Runs steps until `milliseconds` have gone by; true once there are none left. Always takes at least one. */
export function runFor(steps: Steps<unknown>, milliseconds: number, now: () => number = () => performance.now()): boolean {
  const until = now() + milliseconds;
  do { if (steps.next().done) return true; } while (now() < until);
  return false;
}

/** Runs steps to the end at once, for when the result cannot wait. */
export function finish<Result>(steps: Steps<Result>): Result {
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}
