/**
 * The inspection of the gallery under 白石藏品館: walk the same room again and again, and tell whether something in it
 * has changed. Room 0 is always as it should be, to be learnt by heart. From then on: nothing changed, walk on;
 * something changed, turn back. Six right in a row and the inspection is done; one wrong and it starts again at room 0.
 */
import type { Way } from '../town/gallery';

export const ROOMS_TO_PASS = 6;

/** Everything that can change, and what the keeper calls it afterwards. */
export const CHANGES = {
  'boat-turned': '帆船模型掉了頭',
  'tower-short': '白塔模型變矮了',
  'house-mushroom': '房屋模型換成蘑菇屋',
  'post-gone': '郵筒不見了',
  'post-blue': '紅色郵筒變成藍色',
  'lamp-gone': '少了一盞街燈',
  'bench-turned': '長椅面向牆壁',
  'planter-cactus': '盆栽換成仙人掌',
  'barrel-extra': '木桶多了一個',
  'chair-gone': '咖啡桌少了一張椅子',
  'stall-gold': '藍白攤位變成金色',
  'snowman': '角落多了一個雪人',
  'volleyball-gone': '展示台上的排球不見了',
  'volleyball-big': '排球變大了',
  'banner-red': '一面藍旗變成紅旗',
  'banner-gone': '少了一面藍旗',
  'clock-time': '時鐘的時間不一樣',
  'harbour-night': '港口的畫變成夜晚',
  'harbour-boat': '港口的畫裡沒有船',
  'meadow-snow': '草原的畫積雪了',
  'eye-shut': '一目元的畫像閉上眼睛',
  'tiles-swapped': '麻將牌的順序不同',
  'fish-turned': '魚的標本轉了方向',
  'carpet-red': '藍地毯變成紅地毯',
  'pendant-gone': '少了一盞吊燈',
  'shield-turned': '牆上的盾牌倒過來了',
} as const satisfies Record<string, string>;
export type ChangeId = keyof typeof CHANGES;
export const CHANGE_IDS = Object.keys(CHANGES) as ChangeId[];

export interface Inspection {
  /** Right answers in a row so far. */
  readonly right: number;
  /** Room 0, the room as it should be, is being looked at. */
  readonly original: boolean;
  readonly change: ChangeId | null;
  /** Changes already shown since the walk began, so they do not come back until all have been. */
  readonly shown: readonly ChangeId[];
  /** Rooms in a row with a change (above 0) or without one (below 0). */
  readonly run: number;
}
export const startInspection = (shown: readonly ChangeId[] = []): Inspection => ({ right: 0, original: true, change: null, shown, run: 0 });

export interface Verdict {
  readonly next: Inspection;
  /** `learnt`: out of room 0, which counts for nothing. */
  readonly outcome: 'learnt' | 'right' | 'wrong' | 'done';
  /** What had changed in the room just left. */
  readonly was: ChangeId | null;
}

/** A little more often than not something has changed; never the same answer more than three times running. */
const CHANGED = .58, LONGEST_RUN = 3;

function nextRoom(from: Inspection, right: number, random: () => number): Inspection {
  const roll = random(), changed = from.run >= LONGEST_RUN ? false : from.run <= -LONGEST_RUN ? true : roll < CHANGED;
  const run = changed ? Math.max(0, from.run) + 1 : Math.min(0, from.run) - 1;
  if (!changed) return { right, original: false, change: null, shown: from.shown, run };
  const fresh = CHANGE_IDS.filter(id => !from.shown.includes(id)), pool = fresh.length ? fresh : CHANGE_IDS.filter(id => id !== from.change);
  const change = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  return { right, original: false, change, shown: fresh.length ? [...from.shown, change] : [change], run };
}

/** The player leaves a room by walking on or turning back. */
export function leaveRoom(state: Inspection, way: Way, random: () => number): Verdict {
  // Turning back from room 0 leads to room 0 again.
  if (state.original) return way === 'on' ? { next: nextRoom(state, 0, random), outcome: 'learnt', was: null } : { next: startInspection(state.shown), outcome: 'learnt', was: null };
  if ((way === 'back') !== (state.change !== null)) return { next: startInspection(state.shown), outcome: 'wrong', was: state.change };
  const right = state.right + 1;
  if (right >= ROOMS_TO_PASS) return { next: { ...state, right }, outcome: 'done', was: state.change };
  return { next: nextRoom(state, right, random), outcome: 'right', was: state.change };
}

/** The keeper's book: inspections finished, and every change ever caught. */
export interface InspectionLog { readonly finished: number; readonly caught: readonly ChangeId[] }
export const EMPTY_INSPECTION_LOG: InspectionLog = { finished: 0, caught: [] };
export function logVerdict(log: InspectionLog, verdict: Verdict): { log: InspectionLog; first: boolean } {
  const good = verdict.outcome === 'right' || verdict.outcome === 'done', first = good && verdict.was !== null && !log.caught.includes(verdict.was);
  if (!first && verdict.outcome !== 'done') return { log, first };
  return { log: { finished: log.finished + (verdict.outcome === 'done' ? 1 : 0), caught: first ? [...log.caught, verdict.was!] : log.caught }, first };
}
