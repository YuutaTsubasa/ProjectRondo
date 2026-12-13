import { cityLocation, type PlanPoint } from '../city/cityPlan';
import type { WalkGrid } from '../city/cityWalks';
import type { Home } from '../city/townsfolk';
import type { RegionPoint } from '../region/regionObjectives';

/**
 * 白石郵政's letter round: a travelling-salesman puzzle on foot. The clerk hands over letters for a few
 * random houses; the clock runs from the counter to the last door. Every set of houses is different, so the
 * round is graded against its own par: the shortest walk from the post office through that set, at a running
 * pace. The result shows the best order next to the player's, so a hard set is not an unfair one.
 */

/** A house a letter goes to: its front step, the walk-grid cell it opens onto, and the name on the envelope. */
export interface Address {
  /** Index in the city's homes. */
  readonly home: number;
  readonly name: string;
  readonly x: number; readonly y: number; readonly z: number;
  readonly cell: PlanPoint;
}
/** What the round needs from the city: the houses' front steps and the walk grid the townsfolk use. */
export interface LetterTown {
  readonly homes: readonly Home[];
  readonly grid: Pick<WalkGrid, 'nearest' | 'heightAt' | 'path'>;
  /** The name on an envelope for a house; the White City's street and number by default. */
  readonly addressName?: (home: number, x: number, y: number, z: number) => string;
}
/** An order to visit the addresses in (indices into the round's addresses), and its walking length in metres. */
export interface Route { readonly order: readonly number[]; readonly length: number }
export type LetterGrade = 'S' | 'A' | 'B' | 'C';

export interface LetterRound {
  readonly addresses: readonly Address[];
  /** Walking metres between stops: index 0 is the post office, address `i` is `i + 1`. */
  readonly legs: readonly (readonly number[])[];
  readonly best: Route;
  /** Seconds: the best route at a running pace, with a moment at each door. */
  readonly par: number;
  /** Addresses delivered so far, in the order they were. */
  readonly delivered: readonly number[];
}
export interface LetterResult {
  readonly seconds: number;
  readonly par: number;
  readonly grade: LetterGrade;
  readonly pay: number;
  readonly yours: Route;
  readonly best: Route;
}

/** Letters in a first round, and at most; a round grows by one every two completed. */
export const FIRST_LETTERS = 3, MAX_LETTERS = 5;
/** The knight's running speed (MovementConstants.runSpeed), in metres a second. */
export const PAR_SPEED = 8;
/** Seconds allowed at each door: slowing down, the button, turning to go. */
export const STOP_SECONDS = 1.5;
/** Time over par, as a fraction of it, that each grade allows. */
const GRADE_LIMITS: readonly (readonly [LetterGrade, number])[] = [['S', 1.1], ['A', 1.3], ['B', 1.6]];
/** Postage: per letter, per metre of the best route, and the grade's share. */
const LETTER_PAY = 20, PAY_PER_METRE = .1;
const GRADE_PAY: Record<LetterGrade, number> = { S: 1.5, A: 1.25, B: 1, C: .8 };
/** A door counts only if the walk grid reaches within this of its step. */
const DOOR_REACH = 1.6;
/** Targets stand at least this far apart, and from the post office, unless the city runs out of such houses. */
const SPACING = 14;
/** Houses this close to a place that is not a home (the post office, the parlor) get no letters. */
const AVOID_RADIUS = 3;
/** Delivering is done standing within this of the step, at the step's own level. */
const DELIVER_REACH = 2.4, DELIVER_HEIGHT_REACH = 1.6, CAPSULE_LIFT = 1.2;
/** A leg the grid cannot route is walked as a straight line made this much longer. */
const DETOUR = 1.4;

export const lettersForRound = (completed: number) => Math.min(MAX_LETTERS, FIRST_LETTERS + Math.floor(Math.max(0, completed) / 2));

/** A repeatable source of numbers in [0, 1) (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The street a door is on and the house's number, as written on the envelope: 「成員街 74 號」. */
export function addressName(home: number, x: number, y: number, z: number): string {
  return `${cityLocation(x, y + CAPSULE_LIFT, z).split(' · ')[0]} ${home + 1} 號`;
}

/** Every house whose door the walk grid reaches, except those beside `avoid`. */
export function letterAddresses(town: LetterTown, avoid: readonly Pick<RegionPoint, 'x' | 'z'>[]): Address[] {
  return town.homes.flatMap((home, i): Address[] => {
    if (avoid.some(p => Math.hypot(p.x - home.x, p.z - home.z) < AVOID_RADIUS)) return [];
    const cell = town.grid.nearest(home.x, home.z, DOOR_REACH), y = cell && town.grid.heightAt(cell[0], cell[1]);
    if (!cell || y === null) return [];
    return [{ home: i, name: (town.addressName ?? addressName)(i, home.x, y, home.z), x: home.x, y, z: home.z, cell }];
  });
}

const apart = (a: Pick<Address, 'x' | 'z'>, b: Pick<Address, 'x' | 'z'>, spacing: number) => Math.hypot(a.x - b.x, a.z - b.z) >= spacing;

/**
 * `count` addresses in random order, spread out: each at least SPACING from the others and from `origin`, the
 * spacing halving and then dropping if the city has too few such houses. `reachable` is asked only of houses
 * that would be picked.
 */
export function pickAddresses(candidates: readonly Address[], count: number, random: () => number, origin: Pick<Address, 'x' | 'z'>, reachable: (address: Address) => boolean): Address[] {
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const known = new Map<Address, boolean>();
  const reaches = (a: Address) => { if (!known.has(a)) known.set(a, reachable(a)); return known.get(a)!; };
  let chosen: Address[] = [];
  for (const spacing of [SPACING, SPACING / 2, 0]) {
    chosen = [];
    for (const a of shuffled) {
      if (chosen.length === count) break;
      if (apart(a, origin, spacing) && chosen.every(c => apart(a, c, spacing)) && reaches(a)) chosen.push(a);
    }
    if (chosen.length === count) break;
  }
  return chosen;
}

/** Metres along a path of plan points. */
export const pathLength = (path: readonly PlanPoint[]) => path.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - path[i][0], z - path[i][1]), 0);

/** The length of visiting `order` from the post office (stop 0), ending at the last address. */
export const routeLength = (legs: LetterRound['legs'], order: readonly number[]) => order.reduce((sum, stop, i) => sum + legs[i === 0 ? 0 : order[i - 1] + 1][stop + 1], 0);

/** Every order of `0..n-1`. Rounds hold at most MAX_LETTERS, so there are at most 120. */
function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap(rest => Array.from({ length: n }, (_, at) => [...rest.slice(0, at), n - 1, ...rest.slice(at)]));
}
/** The shortest open walk from the post office through every address. Ties go to the first order found. */
export function shortestRoute(legs: LetterRound['legs']): Route {
  return permutations(legs.length - 1).reduce<Route>((best, order) => {
    const length = routeLength(legs, order);
    return length < best.length ? { order, length } : best;
  }, { order: [], length: Infinity });
}

export const parSeconds = (length: number, stops: number) => Math.round((length / PAR_SPEED + stops * STOP_SECONDS) * 10) / 10;
export function gradeFor(seconds: number, par: number): LetterGrade {
  return GRADE_LIMITS.find(([, limit]) => seconds <= par * limit)?.[0] ?? 'C';
}
export const postageFor = (grade: LetterGrade, letters: number, bestLength: number) => Math.round((letters * LETTER_PAY + bestLength * PAY_PER_METRE) * GRADE_PAY[grade]);

/** Walking metres between two plan points, through the grid; a little over the straight line where it has no way. */
function walk(town: LetterTown, from: PlanPoint, to: PlanPoint): number {
  const path = town.grid.path(from, to);
  return path ? pathLength(path) : Math.hypot(to[0] - from[0], to[1] - from[1]) * DETOUR;
}

/**
 * Picks `count` houses for a round from the post office's step, and works out its par. Null if the walk grid
 * does not reach the post office or the city has no houses to send letters to.
 */
export function planLetterRound(town: LetterTown, office: Pick<RegionPoint, 'x' | 'z'>, count: number, random: () => number, avoid: readonly Pick<RegionPoint, 'x' | 'z'>[] = []): LetterRound | null {
  const start = town.grid.nearest(office.x, office.z, DOOR_REACH);
  if (!start) return null;
  const origin = { x: start[0], z: start[1] };
  const addresses = pickAddresses(letterAddresses(town, avoid), count, random, origin, a => town.grid.path(start, a.cell) !== null);
  if (!addresses.length) return null;
  const stops = [start, ...addresses.map(a => a.cell)];
  const legs = stops.map(() => stops.map(() => 0));
  stops.forEach((a, i) => stops.forEach((b, j) => { if (j > i) legs[i][j] = legs[j][i] = walk(town, a, b); }));
  const best = shortestRoute(legs);
  return { addresses, legs, best, par: parSeconds(best.length, addresses.length), delivered: [] };
}

export const lettersLeft = (round: LetterRound) => round.addresses.length - round.delivered.length;
const pending = (round: LetterRound) => round.addresses.map((a, i) => ({ a, i })).filter(({ i }) => !round.delivered.includes(i));

/** The undelivered address nearest a point, in a straight line: where guidance points. */
export function nearestLetter(round: LetterRound, x: number, z: number): Address | undefined {
  return pending(round).sort((p, q) => Math.hypot(p.a.x - x, p.a.z - z) - Math.hypot(q.a.x - x, q.a.z - z))[0]?.a;
}
/** The undelivered address whose step the player stands at, if any. */
export function letterAt(round: LetterRound, position: RegionPoint): number | undefined {
  return pending(round).find(({ a }) => Math.hypot(a.x - position.x, a.z - position.z) <= DELIVER_REACH && Math.abs(position.y - CAPSULE_LIFT - a.y) <= DELIVER_HEIGHT_REACH)?.i;
}
export function deliverLetter(round: LetterRound, index: number): LetterRound {
  if (index < 0 || index >= round.addresses.length || round.delivered.includes(index)) return round;
  return { ...round, delivered: [...round.delivered, index] };
}
/** Grades a finished round, taking `seconds` from the counter to the last door. */
export function finishLetterRound(round: LetterRound, seconds: number): LetterResult {
  const grade = gradeFor(seconds, round.par);
  return {
    seconds, par: round.par, grade, best: round.best,
    pay: postageFor(grade, round.addresses.length, round.best.length),
    yours: { order: round.delivered, length: routeLength(round.legs, round.delivered) },
  };
}

/**
 * The post office's own book: rounds finished, postage earned, grades and the best time against par. Kept apart
 * from region progress. There is no wallet yet: when there is one, `pay` is what moves into it.
 */
export interface LetterLog {
  readonly version: 1;
  readonly rounds: number;
  readonly pay: number;
  readonly grades: Readonly<Record<LetterGrade, number>>;
  /** The lowest time ÷ par of any round, or null before the first. */
  readonly bestRatio: number | null;
}
export const EMPTY_LETTER_LOG: LetterLog = { version: 1, rounds: 0, pay: 0, grades: { S: 0, A: 0, B: 0, C: 0 }, bestRatio: null };
export function logLetterRound(log: LetterLog, result: LetterResult): { log: LetterLog; record: boolean } {
  const ratio = result.seconds / result.par, record = log.bestRatio === null || ratio < log.bestRatio;
  return {
    log: { version: 1, rounds: log.rounds + 1, pay: log.pay + result.pay, grades: { ...log.grades, [result.grade]: log.grades[result.grade] + 1 }, bestRatio: record ? ratio : log.bestRatio },
    record,
  };
}
const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 ? value as number : 0;
/** Reads a stored book, keeping what is well formed. */
export function parseLetterLog(value: unknown): LetterLog {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) return EMPTY_LETTER_LOG;
  const raw = value as { rounds?: unknown; pay?: unknown; grades?: unknown; bestRatio?: unknown };
  const grades = raw.grades && typeof raw.grades === 'object' ? raw.grades as Record<string, unknown> : {};
  const ratio = raw.bestRatio;
  return {
    version: 1, rounds: count(raw.rounds), pay: count(raw.pay),
    grades: { S: count(grades.S), A: count(grades.A), B: count(grades.B), C: count(grades.C) },
    bestRatio: typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0 ? ratio : null,
  };
}
