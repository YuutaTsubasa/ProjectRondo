/**
 * Fishing off the cove's jetty, as pure rules stepped at a fixed rate.
 *
 * One button does everything: hold to swing the rod back (the power gauge swings up and down), let go to
 * cast; when the float goes under, press to strike; then hold to reel. Reeling pulls the fish in but
 * tightens the line, and a fish on a run tightens it faster and takes line back if you let go. Too tight
 * and it snaps; too much line out and the fish is gone.
 */

export const FISHING_STEP = 1 / 60;

export interface FishSpecies {
  readonly id: string;
  readonly name: string;
  /** One to three stars. */
  readonly stars: 1 | 2 | 3;
  /** How often it bites, relative to the others it can be. */
  readonly weight: number;
  /** It only bites at least this far out, in metres. */
  readonly reach: number;
  /** How hard it pulls: 0 to 1. */
  readonly strength: number;
  /** Length in centimetres. */
  readonly size: readonly [number, number];
  readonly note: string;
}

export const FISH: readonly FishSpecies[] = [
  { id: 'sardine', name: '沙丁魚', stars: 1, weight: 10, reach: 0, strength: .1, size: [12, 22], note: '成群在灣口打轉，一下竿就上鉤。' },
  { id: 'scad', name: '竹筴魚', stars: 1, weight: 8, reach: 0, strength: .2, size: [18, 32], note: '側線上一排硬鱗，像竹節。' },
  { id: 'mackerel', name: '鯖魚', stars: 1, weight: 6, reach: 8, strength: .35, size: [25, 42], note: '背上的波紋在水裡閃著藍光。' },
  { id: 'bream', name: '黑鯛', stars: 2, weight: 5, reach: 10, strength: .45, size: [25, 48], note: '躲在碼頭的石縫邊，很會吐餌。' },
  { id: 'seabass', name: '鱸魚', stars: 2, weight: 4, reach: 14, strength: .55, size: [35, 70], note: '一上鉤就往外海衝，要穩住。' },
  { id: 'redsnapper', name: '真鯛', stars: 2, weight: 3, reach: 16, strength: .6, size: [30, 65], note: '粉紅的身子帶著藍點，王城宴席上的魚。' },
  { id: 'mahimahi', name: '鬼頭刀', stars: 3, weight: 1.6, reach: 20, strength: .78, size: [60, 120], note: '金綠色的身子，會跳出海面掙扎。' },
  { id: 'marlin', name: '旗魚', stars: 3, weight: .6, reach: 24, strength: .95, size: [150, 280], note: '潮音海灣的傳說。真的有人釣到過嗎？' },
];

export type FishingPhase = 'ready' | 'charging' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught' | 'escaped' | 'snapped';
export interface FishCatch { readonly species: FishSpecies; readonly size: number }
export type FishingEvent =
  | { readonly type: 'cast'; readonly distance: number } | { readonly type: 'splash' } | { readonly type: 'nibble' }
  | { readonly type: 'bite' } | { readonly type: 'hook' } | { readonly type: 'early' } | { readonly type: 'run' }
  | { readonly type: 'caught'; readonly fish: FishCatch } | { readonly type: 'escaped' } | { readonly type: 'snapped' };

export interface FishingState {
  phase: FishingPhase;
  /** Seconds in this phase. */
  time: number;
  /** The gauge while charging, 0 to 1; kept for the cast. */
  power: number;
  /** How far the float landed, in metres. */
  cast: number;
  /** Line out, in metres: the float's distance from the rod tip. */
  line: number;
  /** 0 slack to 1 snapping. */
  tension: number;
  /** Seconds to the bite, or the next nibble. */
  biteAt: number;
  nibbleAt: number;
  /** The fish on the line, once it has bitten. */
  fish: FishCatch | null;
  /** Seconds left of the fish's current run; 0 while it rests. */
  run: number;
  /** Seconds until it runs again. */
  restFor: number;
  seed: number;
  events: FishingEvent[];
}
export interface FishingInput { readonly held: boolean; readonly pressed: boolean }

export const CAST = { min: 5, max: 28, flight: .8 } as const;
const CHARGE_PERIOD = 1.6, BITE_WINDOW = .75, SHOW_FOR = 2.6, SLIP = 10;
const REEL = 3.2, RUN_TAKES = 2.2, TIGHTEN = .05, RUN_TIGHTEN = .75, SLACKEN = .6;

/** A small deterministic generator: mulberry32. */
function random(state: FishingState): number {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (state: FishingState, low: number, high: number) => low + (high - low) * random(state);

export function createFishing(seed = Date.now()): FishingState {
  return { phase: 'ready', time: 0, power: 0, cast: 0, line: 0, tension: 0, biteAt: 0, nibbleAt: 0, fish: null, run: 0, restFor: 0, seed: seed | 0, events: [] };
}

/** Which fish bite this far out: only those whose reach it is, the rarer the further. */
export function fishWithin(distance: number): FishSpecies[] {
  return FISH.filter(f => distance >= f.reach);
}
/** Picks the fish that bites at `distance`, weighted. */
export function pickFish(state: FishingState, distance: number): FishCatch {
  const pool = fishWithin(distance), total = pool.reduce((sum, f) => sum + f.weight, 0);
  let roll = random(state) * total, species = pool[pool.length - 1];
  for (const f of pool) { roll -= f.weight; if (roll < 0) { species = f; break; } }
  // Sizes lean small: the square of a uniform draw.
  const r = random(state), size = species.size[0] + (species.size[1] - species.size[0]) * r * r;
  return { species, size: Math.round(size) };
}

/** The power gauge: up and down while the button is held. */
export const chargeAt = (seconds: number) => 1 - Math.abs(((seconds / CHARGE_PERIOD) % 1) * 2 - 1);

function enter(state: FishingState, phase: FishingPhase): void { state.phase = phase; state.time = 0; }

/** Advances one fixed step. `events` holds what happened in it. */
export function stepFishing(state: FishingState, input: FishingInput, dt = FISHING_STEP): void {
  state.events = [];
  state.time += dt;
  const emit = (event: FishingEvent) => state.events.push(event);
  switch (state.phase) {
    case 'ready':
      if (input.pressed || input.held) { enter(state, 'charging'); state.power = 0; }
      break;
    case 'charging':
      state.power = chargeAt(state.time);
      if (!input.held) {
        state.cast = CAST.min + (CAST.max - CAST.min) * state.power; state.line = 0;
        enter(state, 'casting'); emit({ type: 'cast', distance: state.cast });
      }
      break;
    case 'casting':
      state.line = state.cast * Math.min(1, state.time / CAST.flight);
      if (state.time >= CAST.flight) {
        state.line = state.cast; enter(state, 'waiting'); emit({ type: 'splash' });
        state.biteAt = between(state, 2, 6.5); state.nibbleAt = between(state, .8, Math.max(1, state.biteAt - .6));
      }
      break;
    case 'waiting':
      if (input.pressed) { // Too early: the fish takes fright and comes round again later.
        emit({ type: 'early' }); state.biteAt = state.time + between(state, 2.5, 5); state.nibbleAt = state.time + between(state, 1, 2);
        break;
      }
      if (state.time >= state.nibbleAt && state.nibbleAt < state.biteAt - .3) { emit({ type: 'nibble' }); state.nibbleAt = state.time + between(state, .7, 1.6); }
      if (state.time >= state.biteAt) { state.fish = pickFish(state, state.cast); enter(state, 'bite'); emit({ type: 'bite' }); }
      break;
    case 'bite': {
      // Big fish give a shorter moment to strike.
      const window = BITE_WINDOW - (state.fish?.species.strength ?? 0) * .25;
      if (input.pressed) { enter(state, 'reeling'); state.tension = .25; state.run = 0; state.restFor = between(state, .6, 1.4); emit({ type: 'hook' }); }
      else if (state.time > window) { enter(state, 'escaped'); state.fish = null; emit({ type: 'escaped' }); }
      break;
    }
    case 'reeling': {
      const strength = state.fish?.species.strength ?? 0;
      if (state.run > 0) state.run = Math.max(0, state.run - dt);
      else if ((state.restFor -= dt) <= 0) {
        state.run = between(state, .5, .9 + strength * 1.6); state.restFor = between(state, 1.4 - strength * .6, 2.8 - strength); emit({ type: 'run' });
      }
      const running = state.run > 0;
      if (input.held) {
        state.line -= REEL * (running ? .25 : 1) * dt;
        state.tension += (TIGHTEN + strength * .25 + (running ? RUN_TIGHTEN * (.4 + strength) : 0)) * dt;
      } else {
        if (running) state.line += RUN_TAKES * (.5 + strength) * dt;
        state.tension -= SLACKEN * dt;
      }
      state.tension = Math.max(0, state.tension);
      if (state.tension >= 1) { enter(state, 'snapped'); state.fish = null; emit({ type: 'snapped' }); }
      else if (state.line >= state.cast + SLIP) { enter(state, 'escaped'); state.fish = null; emit({ type: 'escaped' }); }
      else if (state.line <= 0) { state.line = 0; enter(state, 'caught'); emit({ type: 'caught', fish: state.fish! }); }
      break;
    }
    case 'caught': case 'escaped': case 'snapped':
      if (state.time >= SHOW_FOR || (state.time > .5 && input.pressed)) { enter(state, 'ready'); state.fish = null; state.line = 0; state.tension = 0; }
      break;
  }
}

/** What the player has caught: how many of each and the biggest. */
export interface FishingLog { readonly version: 1; readonly records: Readonly<Record<string, { readonly count: number; readonly best: number }>> }
export const EMPTY_FISHING_LOG: FishingLog = { version: 1, records: {} };
export function logCatch(log: FishingLog, fish: FishCatch): { log: FishingLog; first: boolean; record: boolean } {
  const before = log.records[fish.species.id];
  const entry = { count: (before?.count ?? 0) + 1, best: Math.max(before?.best ?? 0, fish.size) };
  return { log: { version: 1, records: { ...log.records, [fish.species.id]: entry } }, first: !before, record: !!before && fish.size > before.best };
}
/** Reads a stored log, keeping only well-formed entries for fish that exist. */
export function parseFishingLog(value: unknown): FishingLog {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) return EMPTY_FISHING_LOG;
  const records: Record<string, { count: number; best: number }> = {}, raw = (value as { records?: unknown }).records;
  if (raw && typeof raw === 'object') for (const f of FISH) {
    const entry = (raw as Record<string, unknown>)[f.id] as { count?: unknown; best?: unknown } | undefined;
    if (entry && Number.isInteger(entry.count) && (entry.count as number) > 0 && Number.isFinite(entry.best) && (entry.best as number) > 0) records[f.id] = { count: entry.count as number, best: entry.best as number };
  }
  return { version: 1, records };
}
