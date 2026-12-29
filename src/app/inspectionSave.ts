import { CHANGE_IDS, EMPTY_INSPECTION_LOG, type ChangeId, type InspectionLog } from '../domain/minigames/inspection';

export const INSPECTION_SAVE_KEY = 'rondo.inspection.v1';
/** 白石藏品館's book of inspections; anything unreadable counts as an empty one. */
export function readInspectionLog(storage?: Pick<Storage, 'getItem'>): InspectionLog {
  try {
    const raw = JSON.parse(storage?.getItem(INSPECTION_SAVE_KEY) ?? 'null');
    if (raw?.version !== 1 || !Number.isSafeInteger(raw.finished) || raw.finished < 0 || !Array.isArray(raw.caught)) return EMPTY_INSPECTION_LOG;
    return { finished: raw.finished, caught: [...new Set<ChangeId>(raw.caught.filter((id: unknown): id is ChangeId => CHANGE_IDS.includes(id as ChangeId)))] };
  } catch { return EMPTY_INSPECTION_LOG; }
}
export function writeInspectionLog(storage: Pick<Storage, 'setItem'> | undefined, log: InspectionLog): boolean {
  try { if (!storage) return false; storage.setItem(INSPECTION_SAVE_KEY, JSON.stringify({ version: 1, ...log })); return true; } catch { return false; }
}
