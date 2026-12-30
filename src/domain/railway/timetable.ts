import { STATIONS, STATION_AT, wrap } from './islandLine';

/** 內回 runs anticlockwise on the inner track, 外回 clockwise on the outer one: both keep left. */
export type Loop = 'inner' | 'outer';
export const LOOPS: readonly Loop[] = ['inner', 'outer'];
export const LOOP_NAMES: Readonly<Record<Loop, { readonly name: string; readonly english: string }>> = {
  inner: { name: '內回', english: 'INNER LOOP' }, outer: { name: '外回', english: 'OUTER LOOP' },
};
export const heading = (loop: Loop): 1 | -1 => loop === 'inner' ? 1 : -1;

export const TRAINS_PER_LOOP = 5;
/** Metres a second, and metres a second each second. */
export const TOP_SPEED = 24, PULL = 1.5;
/** Seconds at a platform, and within them: the doors start to open, start to close, and take this long to do either. */
export const DWELL = 17, DOORS_OPEN_AT = .8, DOORS_CLOSE_AT = 14.4, DOOR_SECONDS = 1.3;

interface Leg { readonly from: number; readonly to: number; readonly start: number; readonly length: number; readonly seconds: number; readonly begins: number }
const RAMP = TOP_SPEED / PULL, RAMP_METRES = TOP_SPEED * RAMP / 2;
/** Metres covered `t` seconds after leaving on a run of this length, and the speed then. */
function run(length: number, seconds: number, t: number): { metres: number; speed: number } {
  if (t < RAMP) return { metres: PULL * t * t / 2, speed: PULL * t };
  const left = seconds - t;
  if (left < RAMP) return { metres: length - PULL * left * left / 2, speed: PULL * left };
  return { metres: RAMP_METRES + TOP_SPEED * (t - RAMP), speed: TOP_SPEED };
}
const LEGS: Readonly<Record<Loop, readonly Leg[]>> = { inner: legs('inner'), outer: legs('outer') };
function legs(loop: Loop): Leg[] {
  const n = STATIONS.length, way = heading(loop), result: Leg[] = [];
  let begins = 0;
  for (let i = 0, from = 0; i < n; i++) {
    const to = (from + way + n) % n, length = wrap(way * (STATION_AT[to] - STATION_AT[from])), seconds = (length - 2 * RAMP_METRES) / TOP_SPEED + 2 * RAMP;
    result.push({ from, to, start: STATION_AT[from], length, seconds, begins });
    begins += DWELL + seconds; from = to;
  }
  return result;
}
/** Seconds once round, stops included: the same both ways. */
export const LAP_SECONDS = LEGS.inner.reduce((sum, leg) => sum + DWELL + leg.seconds, 0);
/** Seconds between trains the same way. */
export const HEADWAY = LAP_SECONDS / TRAINS_PER_LOOP;

export interface TrainState {
  readonly loop: Loop; readonly index: number;
  /** Metres along the line of the train's middle. */
  readonly at: number;
  readonly speed: number;
  /** The station it stands at, as an index of STATIONS, or null on its way. */
  readonly stopped: number | null;
  /** The station it stands at, or else the one it left, and the one it is going to. */
  readonly last: number; readonly next: number;
  /** 0 shut to 1 open. */
  readonly doors: number;
  /** Seconds until it leaves this platform, or arrives at the next. */
  readonly seconds: number;
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Where a train is, `seconds` into the day. The two loops are half a gap apart, so a platform is seldom empty for long. */
export function trainAt(loop: Loop, index: number, seconds: number): TrainState {
  const shift = (index + (loop === 'outer' ? .5 : 0)) * HEADWAY, time = (((seconds + shift) % LAP_SECONDS) + LAP_SECONDS) % LAP_SECONDS;
  const legs = LEGS[loop], leg = legs.findLast(l => l.begins <= time)!, into = time - leg.begins;
  const base = { loop, index, last: leg.from, next: leg.to };
  if (into < DWELL) {
    const doors = Math.min(clamp((into - DOORS_OPEN_AT) / DOOR_SECONDS), clamp((DOORS_CLOSE_AT + DOOR_SECONDS - into) / DOOR_SECONDS));
    return { ...base, at: leg.start, speed: 0, stopped: leg.from, doors, seconds: DWELL - into };
  }
  const { metres, speed } = run(leg.length, leg.seconds, into - DWELL);
  return { ...base, at: wrap(leg.start + heading(loop) * metres), speed, stopped: null, doors: 0, seconds: leg.seconds - (into - DWELL) };
}
/** Seconds until the next train this way stands at a station, 0 while one does. */
export function nextTrain(loop: Loop, station: number, seconds: number): number {
  let soonest = Infinity;
  for (let i = 0; i < TRAINS_PER_LOOP; i++) {
    let state = trainAt(loop, i, seconds), wait = 0;
    for (let hop = 0; hop <= STATIONS.length; hop++) {
      if (state.stopped === station) break;
      wait += state.seconds + .01; state = trainAt(loop, i, seconds + wait);
      if (state.stopped === null) { wait += state.seconds + .01; state = trainAt(loop, i, seconds + wait); }
    }
    if (state.stopped === station) soonest = Math.min(soonest, wait);
  }
  return soonest;
}
