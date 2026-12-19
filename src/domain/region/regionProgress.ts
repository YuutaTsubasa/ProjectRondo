/** What the player has found and finished. Nothing here gates anything; it outlives disposable scenes. */
/** The stages finished from the overworld: only the main stage is entered there now. */
export const REGION_EXPEDITIONS = ['town-1'] as const;
/** The skyway and the aqueduct were entered from the city before the main stage replaced them. Saves keep them as they were. */
const LEGACY_EXPEDITIONS = ['course', 'palace'] as const;
export type RegionExpeditionId = typeof REGION_EXPEDITIONS[number];
type SavedExpeditionId = RegionExpeditionId | typeof LEGACY_EXPEDITIONS[number];
export function isRegionExpedition(id: string): id is RegionExpeditionId {
  return (REGION_EXPEDITIONS as readonly string[]).includes(id);
}
export function regionExpeditionDone(progress: RegionProgress, id: string): boolean {
  return (progress.completedExpeditions as readonly string[]).includes(id);
}
/** How many of the overworld's current stages are finished; a legacy record counts for none of them. */
export function completedRegionExpeditions(progress: RegionProgress): number {
  return REGION_EXPEDITIONS.filter(id => progress.completedExpeditions.includes(id)).length;
}
export const REGION_VISTAS = ['homecoming', 'signal', 'ridge', 'cove', 'watch'] as const;

export interface RegionProgress {
  readonly version: 1;
  readonly discoveries: readonly string[];
  readonly completedExpeditions: readonly SavedExpeditionId[];
}

export function createRegionProgress(): RegionProgress {
  return { version: 1, discoveries: [], completedExpeditions: [] };
}

/** Call only for a real stage goal, not for leaving or retrying. */
export function completeRegionExpedition(progress: RegionProgress, id: RegionExpeditionId): RegionProgress {
  if (progress.completedExpeditions.includes(id)) return progress;
  return { ...progress, completedExpeditions: [...progress.completedExpeditions, id] };
}

export function discoverRegionSite(progress: RegionProgress, id: string): RegionProgress {
  if (!(REGION_VISTAS as readonly string[]).includes(id) || progress.discoveries.includes(id)) return progress;
  return { ...progress, discoveries: [...progress.discoveries, id] };
}

function uniqueAllowedList(value: unknown, allowed: readonly string[]): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string' && allowed.includes(item)) &&
    new Set(value).size === value.length;
}

/** Saves from the removed chapter story carry a `chapter`; it is dropped and the records are kept. */
export function validateRegionProgress(value: unknown): RegionProgress | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.version !== 1 || !uniqueAllowedList(candidate.discoveries, REGION_VISTAS) ||
    !uniqueAllowedList(candidate.completedExpeditions, [...REGION_EXPEDITIONS, ...LEGACY_EXPEDITIONS])) return null;
  return {
    version: 1, discoveries: [...candidate.discoveries],
    completedExpeditions: [...candidate.completedExpeditions] as SavedExpeditionId[],
  };
}
