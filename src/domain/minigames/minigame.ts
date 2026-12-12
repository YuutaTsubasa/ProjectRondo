import { TOWNS, type TownId } from '../continent/continent';

/**
 * Each continental town's own game, played at a spot in its square on a board of its own (640 × 360 units, y
 * down). Every game is a pure simulation: `step` advances it by `dt` seconds under the player's controls.
 */
export type MinigameId = 'fairy-tennis' | 'hot-spring-inn' | 'snowball-fight' | 'desert-bike';
export type MinigameGrade = 'S' | 'A' | 'B' | 'C';
export const BOARD = { width: 640, height: 360 } as const;

/** Directions held, and the two buttons: held, and pressed since the last step. A pointer is in board units. */
export interface MinigameInput {
  readonly left: boolean; readonly right: boolean; readonly up: boolean; readonly down: boolean;
  readonly action: boolean; readonly actionPressed: boolean;
  readonly alt: boolean; readonly altPressed: boolean;
  readonly pointer?: { readonly x: number; readonly y: number; readonly pressed: boolean };
}
export const NO_INPUT: MinigameInput = { left: false, right: false, up: false, down: false, action: false, actionPressed: false, alt: false, altPressed: false };

export interface MinigameResult { readonly score: number; readonly grade: MinigameGrade; readonly line: string }
export interface MinigameRules<S> {
  create(seed: number): S;
  step(state: S, input: MinigameInput, dt: number): S;
  /** What the board's header shows: the score, and the time or the state of play. */
  hud(state: S): { readonly score: string; readonly status: string };
  /** Null while the game goes on. */
  result(state: S): MinigameResult | null;
}

/** Where each game is played: a spot in the town's square, from its middle. */
export interface MinigameSpot { readonly id: MinigameId; readonly town: TownId; readonly name: string; readonly english: string; readonly dx: number; readonly dz: number }
export const MINIGAME_SPOTS: readonly MinigameSpot[] = [
  { id: 'fairy-tennis', town: 'fairy-village', name: '妖精網球', english: 'FAIRY TENNIS', dx: 0, dz: -16 },
  { id: 'hot-spring-inn', town: 'hot-spring', name: '溫泉旅館', english: 'HOT SPRING INN', dx: 0, dz: -18 },
  { id: 'desert-bike', town: 'oasis', name: '沙漠機車', english: 'DESERT BIKE RACE', dx: 0, dz: -21 },
  { id: 'snowball-fight', town: 'ice-town', name: '打雪仗', english: 'SNOWBALL FIGHT', dx: 0, dz: -13 },
];
export const spotPoint = (spot: MinigameSpot) => { const t = TOWNS.find(t => t.id === spot.town)!; return { x: t.x + spot.dx, z: t.z + spot.dz }; };
const SPOT_REACH = 3;
/** The game whose spot the knight stands at, if any. */
export function minigameAt(x: number, z: number): MinigameSpot | undefined {
  return MINIGAME_SPOTS.find(s => { const p = spotPoint(s); return Math.hypot(x - p.x, z - p.z) <= SPOT_REACH; });
}

/** A small seeded generator, so a game can be replayed in tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const gradeOf = (score: number, s: number, a: number, b: number): MinigameGrade => score >= s ? 'S' : score >= a ? 'A' : score >= b ? 'B' : 'C';
export const formatSeconds = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

/** Best scores and plays, per game. */
export interface MinigameLog { readonly version: 1; readonly best: Partial<Record<MinigameId, number>>; readonly plays: Partial<Record<MinigameId, number>> }
export const EMPTY_MINIGAME_LOG: MinigameLog = { version: 1, best: {}, plays: {} };
export function logMinigame(log: MinigameLog, id: MinigameId, score: number): { log: MinigameLog; record: boolean } {
  const previous = log.best[id], record = previous !== undefined && score > previous;
  return { log: { version: 1, best: { ...log.best, [id]: Math.max(previous ?? 0, score) }, plays: { ...log.plays, [id]: (log.plays[id] ?? 0) + 1 } }, record };
}
const IDS = new Set<string>(MINIGAME_SPOTS.map(s => s.id));
export function parseMinigameLog(value: unknown): MinigameLog {
  if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) return EMPTY_MINIGAME_LOG;
  const pick = (raw: unknown) => {
    const out: Partial<Record<MinigameId, number>> = {};
    if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (IDS.has(k) && Number.isInteger(v) && (v as number) >= 0) out[k as MinigameId] = v as number;
    return out;
  };
  const raw = value as { best?: unknown; plays?: unknown };
  return { version: 1, best: pick(raw.best), plays: pick(raw.plays) };
}
