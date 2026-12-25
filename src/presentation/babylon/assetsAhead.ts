import type { Scene } from '@babylonjs/core/scene';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { ImportMeshAsync, LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';

/**
 * Files a level is about to ask for, downloading before it does. A level builds itself step by step, and each step
 * used to start its own downloads only when the one before had finished; now the network works while the level builds.
 *
 * The bytes are kept here rather than left to the browser's cache: some browsers do not cache a file as large as a
 * knight, and would download it twice.
 */
interface Ahead { readonly bytes: Promise<ArrayBuffer | null>; claimed: boolean }
const ahead = new Map<string, Ahead>();
/** Downloads at once: enough to last while the level holds the main thread, when none can be started, yet still roughly in order. */
const AT_ONCE = 16;

async function download(url: string): Promise<ArrayBuffer | null> {
  try { const response = await fetch(url); return response.ok ? await response.arrayBuffer() : null; } catch { return null; }
}

/**
 * Starts downloading `urls`, first ones first. Call the returned function once the level is built, or has failed:
 * it lets go of the bytes, and skips what nobody asked for.
 */
export function fetchAhead(urls: readonly string[]): () => void {
  const mine = new Map<string, Ahead>(), queue: (() => Promise<void>)[] = [];
  let over = false;
  for (const url of new Set(urls)) {
    if (ahead.has(url)) continue;
    let settle!: (bytes: ArrayBuffer | null) => void;
    const entry: Ahead = { bytes: new Promise(resolve => { settle = resolve; }), claimed: false };
    ahead.set(url, entry); mine.set(url, entry);
    queue.push(async () => settle(over && !entry.claimed ? null : await download(url)));
  }
  const work = async () => { for (let next = queue.shift(); next; next = queue.shift()) await next(); };
  for (let i = 0; i < AT_ONCE; i++) void work();
  return () => { over = true; for (const [url, entry] of mine) if (ahead.get(url) === entry) ahead.delete(url); };
}

/** A copy of a file being downloaded ahead, the caller's to change; null if it is not, or did not arrive: load it from its URL. */
export async function bytesAhead(url: string): Promise<ArrayBuffer | null> {
  const entry = ahead.get(url);
  if (!entry) return null;
  entry.claimed = true;
  return (await entry.bytes)?.slice(0) ?? null;
}

const GLB = { pluginExtension: '.glb' } as const;
async function modelFrom<T>(url: string, scene: Scene, load: (source: string | Uint8Array) => Promise<T>): Promise<T> {
  if (!ahead.has(url)) return load(url);
  // The scene is not ready while a model is on its way, as when Babylon downloads it.
  const waiting = { url };
  scene.addPendingData(waiting);
  try {
    const bytes = await bytesAhead(url);
    if (scene.isDisposed) throw new Error(`The level was left before ${url} arrived`);
    return await load(bytes ? new Uint8Array(bytes) : url);
  } finally { scene.removePendingData(waiting); }
}
/** LoadAssetContainerAsync for a GLB, from the bytes downloaded ahead when there are any. */
export const loadModelContainer = (url: string, scene: Scene): Promise<AssetContainer> => modelFrom(url, scene, source => LoadAssetContainerAsync(source, scene, GLB));
/** ImportMeshAsync for a GLB, from the bytes downloaded ahead when there are any. */
export const importModel = (url: string, scene: Scene) => modelFrom(url, scene, source => ImportMeshAsync(source, scene, GLB));
