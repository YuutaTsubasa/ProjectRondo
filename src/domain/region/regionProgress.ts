/** What the player has found and finished. Nothing here gates anything; it outlives disposable scenes. */
export type RegionExpeditionId = 'course' | 'palace';
export const REGION_VISTAS = ['homecoming', 'signal', 'ridge', 'cove', 'watch'] as const;

export interface RegionProgress {
  readonly version: 1;
  readonly discoveries: readonly string[];
  readonly completedExpeditions: readonly RegionExpeditionId[];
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
    !uniqueAllowedList(candidate.completedExpeditions, ['course', 'palace'])) return null;
  return {
    version: 1, discoveries: [...candidate.discoveries],
    completedExpeditions: [...candidate.completedExpeditions] as RegionExpeditionId[],
  };
}
