import { TOWNS, type TownId } from '../continent/continent';

/**
 * Each continental town's own game, played in the world at an arena in or by the town: the rules of each are a
 * pure simulation in its own module (metres and seconds), drawn by presentation/region/townGames.
 */
export type MinigameId = 'fairy-tennis' | 'hot-spring-inn' | 'snowball-fight' | 'desert-bike';
export type MinigameGrade = 'S' | 'A' | 'B' | 'C';
export interface MinigameResult { readonly score: number; readonly grade: MinigameGrade; readonly line: string }

/** Where each game is entered: a pennant by its arena, from the town's middle (east is -X). */
export interface MinigameSpot { readonly id: MinigameId; readonly town: TownId; readonly name: string; readonly english: string; readonly dx: number; readonly dz: number }
export const MINIGAME_SPOTS: readonly MinigameSpot[] = [
  { id: 'fairy-tennis', town: 'fairy-village', name: '妖精網球', english: 'FAIRY TENNIS', dx: 10, dz: -12 },
  { id: 'hot-spring-inn', town: 'hot-spring', name: '溫泉旅館', english: 'HOT SPRING INN', dx: -11.5, dz: -16 },
  { id: 'desert-bike', town: 'oasis', name: '沙漠機車', english: 'DESERT BIKE RACE', dx: 8, dz: 84 },
  { id: 'snowball-fight', town: 'ice-town', name: '打雪仗', english: 'SNOWBALL FIGHT', dx: -1, dz: -26 },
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
