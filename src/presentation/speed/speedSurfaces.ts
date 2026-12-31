import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { rng } from '../../domain/math/rng';
import type { Scene } from '@babylonjs/core/scene';

export const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/** Smooth noise that repeats every `cells`, 0 to 1. */
export function tiled(cells: number, seed: number): (x: number, y: number) => number {
  const random = rng(seed), grid = Array.from({ length: cells * cells }, () => random()), at = (x: number, y: number) => grid[((y % cells) + cells) % cells * cells + ((x % cells) + cells) % cells];
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), tx = smooth(x - ix), ty = smooth(y - iy);
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  };
}
/** A matt material drawn pixel by pixel, that keeps the UVs its meshes were made with. `draw` gets a place from 0 to 1. */
export function drawn(kit: { readonly scene: Scene }, name: string, size: number, draw: (u: number, v: number) => readonly [number, number, number]): PBRMaterial {
  const bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) bytes.set([...draw(x / size, y / size).map(value => Math.max(0, Math.min(255, value))), 255], (y * size + x) * 4);
  const texture = RawTexture.CreateRGBATexture(bytes, size, size, kit.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE; texture.anisotropicFilteringLevel = 8;
  const material = new PBRMaterial(name, kit.scene);
  material.albedoTexture = texture; material.roughness = .9; material.metallic = 0; material.environmentIntensity = .35;
  material.metadata = { alongRoute: true };
  return material;
}
/** Trodden earth, with small stones and fallen leaves in it. */
export function earthMaterial(kit: { readonly scene: Scene }): PBRMaterial {
  const broad = tiled(4, 81), middle = tiled(14, 82), fine = tiled(90, 83), random = rng(84);
  const bits = Array.from({ length: 80 }, () => ({ u: random(), v: random(), r: .006 + random() * .011, stone: random() < .55, tone: .85 + random() * .3 }));
  return drawn(kit, 'forest-earth', 256, (u, v) => {
    const bit = bits.find(b => Math.hypot(Math.min(Math.abs(u - b.u), 1 - Math.abs(u - b.u)), Math.min(Math.abs(v - b.v), 1 - Math.abs(v - b.v))) < b.r);
    if (bit) return (bit.stone ? [186, 176, 152] : [150, 158, 76]).map(value => value * bit.tone) as [number, number, number];
    const tone = .86 + broad(u * 4, v * 4) * .09 + middle(u * 14, v * 14) * .13 + (fine(u * 90, v * 90) - .5) * .12;
    return [183 * tone, 147 * tone, 100 * tone];
  });
}

/** A boardwalk's planks, laid across the way: 16 to a 3 m repeat, butted at staggered joints. */
export function planks(kit: { readonly scene: Scene }): PBRMaterial {
  const size = 256, random = rng(5150), bytes = new Uint8Array(size * size * 4), rows = 16, tall = size / rows;
  const tones = Array.from({ length: rows * 2 }, () => .82 + random() * .3), joints = Array.from({ length: rows }, () => Math.floor(random() * size));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor(y / tall), v = y - row * tall, u = (x - joints[row] + size) % size, piece = u < size / 2 ? 0 : 1;
    const gap = v < 1.5 || Math.min(u, Math.abs(u - size / 2)) < 1.2;
    const grain = .92 + .08 * Math.sin(x * .21 + Math.sin(y * .7 + row) * 2.5) + .04 * Math.sin(x * 1.3 + row * 7);
    const tone = gap ? .5 : tones[row * 2 + piece] * grain;
    bytes.set([Math.min(255, 178 * tone), Math.min(255, 146 * tone), Math.min(255, 104 * tone), 255], (y * size + x) * 4);
  }
  const texture = RawTexture.CreateRGBATexture(bytes, size, size, kit.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE; texture.anisotropicFilteringLevel = 8;
  const material = new PBRMaterial('speed-boards', kit.scene);
  material.albedoTexture = texture; material.roughness = .8; material.metallic = 0; material.environmentIntensity = .3; material.metadata = { alongRoute: true };
  return material;
}

/** Bark: broad ridges wandering up the trunk, deep between them, with moss in the hollows. */
export function barkMaterial(kit: { readonly scene: Scene }): PBRMaterial {
  const wander = tiled(4, 71), fine = tiled(32, 72), patches = tiled(6, 73);
  return drawn(kit, 'speed-bark-ridged', 512, (u, v) => {
    const bent = u * 9 + (wander(u * 4, v * 4) - .5) * 1.7, ridge = Math.abs((bent - Math.floor(bent)) * 2 - 1), grain = fine(u * 32, v * 8 * 4);
    const tone = .5 + smooth(ridge * 1.5) * .42 + (grain - .5) * .22, moss = smooth((patches(u * 6, v * 6) - .58) * 5) * .55;
    return [[148, 116], [114, 138], [84, 62]].map(([bark, green]) => (bark + (green - bark) * moss) * tone * 1.12) as [number, number, number];
  });
}
