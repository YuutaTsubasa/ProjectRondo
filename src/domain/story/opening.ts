/**
 * The opening: the hero sails into the White City's harbour, is met on the quay, tries out the moves and is told to
 * look round the town. A prototype (docs/design/game-plan.md, "Main story"): who meets the hero, what is said and
 * which moves are taught are all placeholders until the user decides them.
 */
export type OpeningPhase =
  /** On the boat, sailing in. */
  | 'voyage'
  /** Landed on the pier, with the guide waiting at its foot. */
  | 'ashore'
  | 'lessons'
  /** Every lesson done: back to the guide. */
  | 'report';

type Ground = { readonly x: number; readonly z: number };
/** On the middle pier, just past where the boat lies, looking along it to the quay. */
export const LANDING = { x: -80, y: .3, z: 88.6 } as const;
export const LANDING_FACING: Ground = { x: 1, z: -.05 };
/** Where the guide waits: on the quay, a step aside of the way straight off the pier. */
export const GUIDE_SPOT = { x: -40.5, y: 2, z: 88.2 } as const;
const GUIDE_REACH = 3.5;
export const nearGuide = (p: { readonly x: number; readonly y: number; readonly z: number }): boolean =>
  Math.hypot(p.x - GUIDE_SPOT.x, p.z - GUIDE_SPOT.z) <= GUIDE_REACH && Math.abs(p.y - GUIDE_SPOT.y - 1.2) < 1.5;

/** Seconds the boat takes, and the seconds at which each line of the voyage comes up. */
export const VOYAGE_SECONDS = 21;
export const VOYAGE_LINES_AT = [1, 8, 15] as const;
/** In from the open sea, between the two lights, and bow on to the middle pier. */
const COURSE: readonly Ground[] = [{ x: -290, z: 128 }, { x: -165, z: 91 }, { x: -93.5, z: 89.4 }];

/** Where the boat is, and its heading (along (sin yaw, cos yaw) in X/Z), after so many seconds: it slows into the pier. */
export function voyageAt(seconds: number): { readonly x: number; readonly z: number; readonly yaw: number } {
  const u = Math.max(0, Math.min(1, seconds / VOYAGE_SECONDS)), t = 1 - (1 - u) ** 1.7, [a, b, c] = COURSE;
  const mix = (axis: 'x' | 'z') => (1 - t) ** 2 * a[axis] + 2 * t * (1 - t) * b[axis] + t ** 2 * c[axis];
  const slope = (axis: 'x' | 'z') => (1 - t) * (b[axis] - a[axis]) + t * (c[axis] - b[axis]);
  return { x: mix('x'), z: mix('z'), yaw: Math.atan2(slope('x'), slope('z')) };
}
/** Which line of the voyage is up, or -1 before the first. */
export const voyageLine = (seconds: number): number => VOYAGE_LINES_AT.filter(at => seconds >= at).length - 1;

export type LessonId = 'jump' | 'air-jump' | 'sword' | 'dash';
export interface Lesson { readonly id: LessonId; /** Times to do it; for the dash, metres. */ readonly goal: number }
export const LESSONS: readonly Lesson[] = [{ id: 'jump', goal: 2 }, { id: 'air-jump', goal: 1 }, { id: 'sword', goal: 2 }, { id: 'dash', goal: 40 }];

/** What the knight is doing this frame. */
export interface LessonSample {
  readonly planarSpeed: number; readonly verticalSpeed?: number; readonly airborne: boolean;
  readonly airJumped?: boolean; readonly swordSeconds?: number | null; readonly dashing?: boolean;
}
export interface LessonState { readonly index: number; readonly done: number; readonly last: LessonSample | null }
export const startLessons = (): LessonState => ({ index: 0, done: 0, last: null });
export const lessonsOver = (state: LessonState): boolean => state.index >= LESSONS.length;

/** How much of a lesson this frame adds: one when a move starts, or the metres dashed. */
function progress(id: LessonId, now: LessonSample, last: LessonSample, dt: number): number {
  const sword = now.swordSeconds ?? null, before = last.swordSeconds ?? null;
  switch (id) {
    // Stepping off an edge is not a jump: that starts downwards.
    case 'jump': return Number(now.airborne && !last.airborne && (now.verticalSpeed ?? 0) > 1);
    case 'air-jump': return Number(!!now.airJumped && !last.airJumped);
    // A second swing straight after the first starts the clock over.
    case 'sword': return Number(sword !== null && (before === null || sword < before));
    case 'dash': return now.dashing ? now.planarSpeed * dt : 0;
  }
}
/** Watches one frame of play. Each lesson counts only while it is the one being taught. */
export function stepLessons(state: LessonState, now: LessonSample, dt: number): LessonState {
  if (lessonsOver(state)) return state;
  const { id, goal } = LESSONS[state.index], done = state.last ? state.done + progress(id, now, state.last, dt) : state.done;
  return done >= goal ? { index: state.index + 1, done: 0, last: now } : { index: state.index, done, last: now };
}
