import { wrapHour, type Rgb } from './dayCycle';

/** Every evening the city sends up fireworks from the sea off its harbour. */
export const SHOW_HOURS = { from: 20, to: 23 } as const;
export const showOn = (hour: number) => { const h = wrapHour(hour); return h >= SHOW_HOURS.from && h < SHOW_HOURS.to; };

/** `ball` opens round, `ring` flat and tilted, `willow` hangs and droops gold, `double` has a second colour at its heart, `star` traces a star. */
export const BURSTS = ['ball', 'ring', 'willow', 'double', 'star'] as const;
export type BurstKind = typeof BURSTS[number];
export interface Shell {
  readonly kind: BurstKind;
  /** Seconds into the show at which it leaves the water. */
  readonly at: number;
  /** Seconds it climbs. */
  readonly climb: number;
  /** Where it opens: metres along the harbour from the middle of the show, up from the sea, and out from the middle. */
  readonly along: number;
  readonly up: number;
  readonly out: number;
  /** Metres the sparks reach. */
  readonly reach: number;
  readonly color: Rgb;
  readonly heart: Rgb;
  /** Turns a ring or a star. */
  readonly tilt: number;
}
/** Seconds from opening to the last spark, by kind. */
export const burstLife = (kind: BurstKind) => kind === 'willow' ? 5.2 : 3.4;

const COLORS: readonly Rgb[] = [[1, .34, .22], [1, .72, .24], [.36, .72, 1], [.42, 1, .56], [1, .42, .78], [.72, .50, 1], [1, .93, .78]];
const GOLD: Rgb = [1, .66, .26];
/** Seconds in one round of the show: single shells, then pairs, then a volley, then a breath. */
export const ROUND = 28;
const STARTS = [0, .9, 2.4, 3.6, 5, 5.3, 7, 7.8, 9.2, 10.4, 10.7, 12.4, 13.4, 14.6, 15.8, 16.1, 18, 18.3, 18.6, 18.9, 19.2, 19.7, 20.2, 20.8, 21.4, 22];
/** From this shell of a round on, they go up as a volley. */
const VOLLEY = 16;
/** The most shells that are ever in the air at once, counted from the climb to the last spark. */
export const MAX_ALOFT = 18;

const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
/** The n-th shell of the show, counted from its beginning. The same every night. */
export function shell(n: number): Shell {
  const round = Math.floor(n / STARTS.length), i = n % STARTS.length, r = (k: number) => hash(n * 7 + k), volley = i >= VOLLEY;
  const kind = i === STARTS.length - 1 || i % 6 === 4 ? 'willow' : BURSTS[Math.floor(r(1) * BURSTS.length)], color = COLORS[Math.floor(r(2) * COLORS.length)];
  // Neighbours in a volley go up side by side instead of on top of each other.
  const along = volley ? ((i - VOLLEY) % 5 - 2) * 46 + (r(3) - .5) * 16 : (r(3) - .5) * 150;
  return {
    kind, at: round * ROUND + STARTS[i], climb: 1.7 + r(4) * .5, along, up: 92 + r(5) * 48, out: (r(6) - .5) * 50,
    reach: kind === 'willow' ? 58 : 36 + r(7) * 20, color: kind === 'willow' ? GOLD : color, heart: COLORS[(COLORS.indexOf(color) + 1 + Math.floor(r(8) * 5)) % COLORS.length], tilt: r(9) * Math.PI,
  };
}
