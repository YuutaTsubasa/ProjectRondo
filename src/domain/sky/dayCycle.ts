
export type Rgb = readonly [r: number, g: number, b: number];
/** Everything the sky and the light need for one moment of the day. Colours are the values the materials take, as drawn. */
export interface SkyLight {
  /** The sky from the horizon up to the zenith. The first is also the fog. */
  readonly horizon: Rgb;
  readonly low: Rgb;
  readonly high: Rgb;
  readonly zenith: Rgb;
  /** The one light that casts shadows: the sun by day, the moon by night. */
  readonly sun: Rgb;
  readonly sunPower: number;
  readonly ambient: Rgb;
  readonly ground: Rgb;
  readonly ambientPower: number;
  /** The flat fill that materials without environment light get. */
  readonly fill: Rgb;
  /** The share of a material's own painted-in fill light that is left, and of the light the armour reflects. */
  readonly glow: number;
  /** The sea's own colour, as a share of its colour by day. */
  readonly sea: Rgb;
  /** Added to the clouds' colour: warm at sunset. */
  readonly clouds: Rgb;
  readonly cloudPower: number;
  readonly stars: number;
  /** How far the lamps and windows are lit. */
  readonly lamps: number;
  /** The low sun's disc, the glow round it and its road of light on the sea. */
  readonly halo: number;
  /** What the sun or the moon glitters like on the sea. */
  readonly glint: Rgb;
  /** How thick the haze is, as a share of the haze by day. */
  readonly haze: number;
}

const DAY: SkyLight = {
  horizon: [.576, .804, 1], low: [.306, .639, .961], high: [.11, .435, .863], zenith: [.059, .31, .706],
  sun: [1, .95, .84], sunPower: 2.9, ambient: [.80, .90, 1], ground: [.52, .50, .47], ambientPower: .36, fill: [.34, .38, .44],
  glow: 1, sea: [1, 1, 1], clouds: [0, 0, 0], cloudPower: 1, stars: 0, lamps: 0,
  halo: 0, glint: [1, .95, .82], haze: 1,
};
const GOLDEN: SkyLight = {
  ...DAY, horizon: [1, .74, .50], low: [.86, .67, .66], high: [.36, .48, .78], zenith: [.12, .27, .60],
  sun: [1, .70, .42], sunPower: 2.3, ambient: [.86, .80, .92], ground: [.50, .42, .40], fill: [.33, .31, .37], glow: .85, sea: [.92, .82, .86], clouds: [.02, -.16, -.32],
};
const DUSK: SkyLight = {
  ...DAY, horizon: [.86, .45, .40], low: [.52, .33, .52], high: [.17, .20, .45], zenith: [.06, .09, .27],
  sun: [1, .55, .42], sunPower: .12, ambient: [.66, .62, .92], ground: [.32, .27, .34], ambientPower: .32, fill: [.20, .18, .28], glow: .5, sea: [.45, .42, .58], clouds: [-.16, -.36, -.30], cloudPower: .85, stars: .25, lamps: .7,
};
const NIGHT: SkyLight = {
  horizon: [.23, .34, .58], low: [.13, .21, .44], high: [.065, .105, .28], zenith: [.03, .05, .17],
  sun: [.55, .70, 1], sunPower: .7, ambient: [.42, .56, 1], ground: [.16, .19, .32], ambientPower: .26, fill: [.17, .22, .38],
  glow: .24, sea: [.20, .22, .34], clouds: [-.42, -.36, -.18], cloudPower: .5, stars: 1, lamps: 1,
  halo: 0, glint: [1, .95, .82], haze: 1,
};
const DAWN: SkyLight = { ...DUSK, horizon: [.78, .46, .46], low: [.44, .36, .57], high: [.16, .22, .49], zenith: [.055, .10, .30], clouds: [-.14, -.30, -.20], stars: .2, lamps: .5, halo: .4, glint: [1, .50, .28], haze: 1.35 };
/** The sun on the edge of the sea. Its glow is added to this sky, which leaves room for it. */
const SUNRISE: SkyLight = {
  ...GOLDEN, horizon: [.92, .62, .47], low: [.68, .56, .66], high: [.32, .47, .78], zenith: [.11, .26, .60],
  sun: [1, .64, .36], sunPower: 2.1, ambient: [.74, .74, 1], fill: [.28, .27, .37], glow: .72, sea: [.70, .62, .74], clouds: [.02, -.20, -.28], halo: 1, glint: [1, .60, .28], haze: 1.3,
};

/** The moon takes over from the sun, and gives way to it, while neither sheds light worth a shadow. */
const DAWN_TURN = 5.3, DUSK_TURN = 18.9;
const KEYS: readonly (readonly [hour: number, light: SkyLight])[] = [
  [0, NIGHT], [4.5, NIGHT], [DAWN_TURN, DAWN], [6, SUNRISE], [6.8, { ...GOLDEN, halo: .8, glint: [1, .78, .48] }], [8, DAY], [16.6, DAY], [18, GOLDEN], [DUSK_TURN, DUSK], [19.8, NIGHT], [24, NIGHT],
];

export const HOURS = 24;
export const wrapHour = (hour: number) => ((hour % HOURS) + HOURS) % HOURS;
/** Whether the moon is the light in the sky. */
export const moonlit = (hour: number) => { const h = wrapHour(hour); return h < DAWN_TURN || h >= DUSK_TURN; };

/** Where the sun stands from nine in the morning on, and where it comes up: degrees from east towards south, and degrees up. */
const NOON = { round: 42, up: 56 }, RISE = { round: 4, up: -3 }, MORNING_ENDS = 9;
/** The way to the sun in the morning, or null when it stands where it does all day. East is -x and south -z. */
export function morningSun(hour: number): { readonly x: number; readonly y: number; readonly z: number } | null {
  const h = wrapHour(hour);
  if (h < DAWN_TURN || h >= MORNING_ENDS) return null;
  const x = (h - DAWN_TURN) / (MORNING_ENDS - DAWN_TURN), t = x * x * (3 - 2 * x), rad = Math.PI / 180, up = mix(RISE.up, NOON.up, t) * rad, round = mix(RISE.round, NOON.round, t) * rad;
  return { x: -Math.cos(up) * Math.cos(round), y: Math.sin(up), z: -Math.cos(up) * Math.sin(round) };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The sky and light at an hour of the day (0 to 24, wrapping). */
export function skyAt(hour: number): SkyLight {
  const h = wrapHour(hour), next = KEYS.findIndex(([at]) => at > h), [to, b] = KEYS[next], [from, a] = KEYS[next - 1];
  if (a === b) return a;
  const x = (h - from) / (to - from), t = x * x * (3 - 2 * x), out: Record<string, number | Rgb> = {};
  for (const key of Object.keys(a) as (keyof SkyLight)[]) {
    const p = a[key], q = b[key];
    out[key] = typeof p === 'number' ? mix(p, q as number, t) : [0, 1, 2].map(i => mix(p[i], (q as Rgb)[i], t)) as unknown as Rgb;
  }
  return out as unknown as SkyLight;
}

/** The player's choice of sky: let the day go by, or hold it at one time. */
export const SKY_CHOICES = ['flow', 'dawn', 'day', 'dusk', 'night'] as const;
export type SkyChoice = typeof SKY_CHOICES[number];
const HELD: Record<Exclude<SkyChoice, 'flow'>, number> = { dawn: 6.05, day: 10, dusk: 18.35, night: 21 };
/** A day of the world lasts this many minutes of play: an hour a minute. */
export const DAY_MINUTES = 24;
const HOURS_PER_SECOND = HOURS / (DAY_MINUTES * 60);
/** The hour every journey begins at. */
export const FIRST_HOUR = 9;

/** The world's clock. It outlives the scenes, so coming back from a stage does not turn back the day. */
export interface WorldClock { hour: number }
export const createWorldClock = (hour = FIRST_HOUR): WorldClock => ({ hour });
/** Moves the clock on by `seconds` of play and returns the hour to show. A held sky leaves the clock standing. */
export function advanceClock(clock: WorldClock, seconds: number, choice: SkyChoice): number {
  if (choice !== 'flow') return HELD[choice];
  clock.hour = wrapHour(clock.hour + Math.max(0, seconds) * HOURS_PER_SECOND);
  return clock.hour;
}
