import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { HEROES } from '../../../src/domain/hero';
import { allPortraits, resolvePortrait, resolvePortraitFace } from '../../../src/presentation/dialogue/portraitLibrary';

const DIR = fileURLToPath(new URL('../../../public/portraits/', import.meta.url));
const fileFor = (url: string) => DIR + url.replace('/portraits/', '');

/** The alpha of the top-left pixel: background, in a cut-out portrait. */
async function cornerAlpha(file: string): Promise<number> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[info.channels - 1];
}

describe('portrait assets', () => {
  it('every URL the library returns exists on disk', () => {
    expect(allPortraits().filter(url => !existsSync(fileFor(url)))).toEqual([]);
  });

  it('ships no portrait file nothing references', () => {
    const referenced = new Set(allPortraits().map(url => url.replace('/portraits/', '')));
    expect(readdirSync(DIR).filter(file => !referenced.has(file))).toEqual([]);
  });

  it('each knight has its own standing portrait and face', () => {
    const stands = HEROES.map(hero => resolvePortrait('normal', hero));
    const faces = HEROES.map(hero => resolvePortraitFace(hero));
    expect(new Set([...stands, ...faces]).size).toBe(HEROES.length * 2);
  });

  it('an unmapped key falls back to the neutral portrait of the same knight', () => {
    for (const hero of HEROES) expect(resolvePortrait('anything-unmapped', hero)).toBe(resolvePortrait('normal', hero));
  });

  // The portrait stands over the live 3D scene, and the HUD crops the face over its own panel: without real alpha
  // the render's background comes back as an opaque rectangle.
  it('every portrait is genuinely transparent', async () => {
    const alphas = await Promise.all(allPortraits().map(url => cornerAlpha(fileFor(url))));
    expect(allPortraits().filter((_, index) => alphas[index] !== 0)).toEqual([]);
  });

  it('every portrait is a single still frame', () => {
    expect(allPortraits().filter(url => readFileSync(fileFor(url)).includes('ANMF'))).toEqual([]);
  });

  it('the face is square, so the HUD diamond crops every knight the same way', async () => {
    const sizes = await Promise.all(HEROES.map(hero => sharp(fileFor(resolvePortraitFace(hero))).metadata()));
    expect(sizes.filter(size => size.width !== size.height)).toEqual([]);
  });
});
