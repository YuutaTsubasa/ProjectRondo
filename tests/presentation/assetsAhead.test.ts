import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import type { Scene } from '@babylonjs/core/scene';

const loader = vi.hoisted(() => ({ load: vi.fn(async (source: unknown) => source) }));
vi.mock('@babylonjs/core/Loading/sceneLoader', () => ({ LoadAssetContainerAsync: loader.load, ImportMeshAsync: loader.load }));
const { bytesAhead, fetchAhead, loadModelContainer } = await import('../../src/presentation/babylon/assetsAhead');
const { regionDownloads } = await import('../../src/presentation/region/regionDownloads');

/** Downloads that finish when the test says so, in the order they were started. */
let started: { url: string; arrive(ok?: boolean): void }[] = [];
const settled = () => new Promise(resolve => setTimeout(resolve, 0));
const pending = new Set<unknown>();
const scene = { isDisposed: false, addPendingData: (d: unknown) => pending.add(d), removePendingData: (d: unknown) => pending.delete(d) };
const asScene = scene as unknown as Scene;
let release = () => {};
const many = (count: number) => Array.from({ length: count }, (_, i) => `file-${i}`);

beforeEach(() => {
  started = []; pending.clear(); scene.isDisposed = false; loader.load.mockClear();
  vi.stubGlobal('fetch', (url: string) => new Promise(resolve => started.push({ url, arrive: (ok = true) => resolve({ ok, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }) })));
});
afterEach(() => { release(); release = () => {}; vi.unstubAllGlobals(); });

it('downloads the first files first, a batch at a time, each once', async () => {
  release = fetchAhead(['a', 'a', ...many(20)]);
  expect(started.map(s => s.url)).toEqual(['a', ...many(15)]);
  started[1].arrive(); await settled();
  expect(started.map(s => s.url)).toEqual(['a', ...many(16)]);
});
it('gives every caller bytes of its own', async () => {
  release = fetchAhead(['a']);
  const both = Promise.all([bytesAhead('a'), bytesAhead('a')]); started[0].arrive();
  const [one, two] = await both;
  new Uint8Array(one!)[0] = 9;
  expect([...new Uint8Array(two!)]).toEqual([1, 2, 3]);
  expect(started).toHaveLength(1);
});
it('loads a model from its bytes, and keeps the scene unready until they arrive', async () => {
  release = fetchAhead(['a']);
  const loading = loadModelContainer('a', asScene);
  expect(pending.size).toBe(1);
  started[0].arrive();
  expect(await loading).toEqual(new Uint8Array([1, 2, 3]));
  expect(pending.size).toBe(0);
});
it('leaves a file that did not arrive, or was not listed, to its URL and its retries', async () => {
  release = fetchAhead(['a']);
  const loading = loadModelContainer('a', asScene); started[0].arrive(false);
  expect(await loading).toBe('a');
  expect(await loadModelContainer('b', asScene)).toBe('b');
});
it('does not build a model into a level that was left', async () => {
  release = fetchAhead(['a']);
  const loading = loadModelContainer('a', asScene); scene.isDisposed = true; started[0].arrive();
  await expect(loading).rejects.toThrow('was left');
  expect(loader.load).not.toHaveBeenCalled(); expect(pending.size).toBe(0);
});
it('once released, finishes what was asked for and skips the rest', async () => {
  release = fetchAhead(['a', ...many(15), 'wanted', 'unwanted']);
  const wanted = bytesAhead('wanted'); release();
  expect(await bytesAhead('a')).toBeNull();
  for (const s of started.slice()) s.arrive();
  await settled(); started.at(-1)!.arrive();
  expect((await wanted)!.byteLength).toBe(3);
  expect(started.map(s => s.url)).not.toContain('unwanted');
});
it('lists only files that exist for the region', () => {
  const urls = regionDownloads();
  expect(urls.length).toBeGreaterThan(40);
  for (const url of urls) expect(existsSync(`public${url.split('?')[0]}`), url).toBe(true);
});
