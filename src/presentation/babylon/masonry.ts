import type { Scene } from '@babylonjs/core/scene';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { createStoneSurfaceData } from '../palace/palaceStoneSurface';

/** Metres covered by one repeat of every masonry texture; divide positions by this for UVs. */
export const MASONRY_METRES = 3;
const SIZE = 512;
/** Blocks per repeat across and up, how far every other row shifts, the joint's half width in pixels and how much blocks differ. */
const BONDS = {
  wall: { across: 4, up: 8, joint: 1.5, relief: .35, tone: 9 },
  paving: { across: 3, up: 4, joint: 1.8, relief: .35, tone: 12 },
  slate: { across: 12, up: 16, joint: 1.4, relief: .6, tone: 26 },
} as const;
export type Masonry = keyof typeof BONDS | 'rock';

/** Height of bare rock, seamless: long level beds broken up by finer grain. */
function rockHeight(): Float32Array {
  const height = new Float32Array(SIZE * SIZE), random = (x: number, y: number, seed: number) => (Math.imul(Math.imul(x * 73 + y * 179 + seed * 283 + 11, 2654435761) ^ 0x5bd1e995, 1597334677) >>> 16 & 1023) / 1023;
  for (const [across, up, weight] of [[3, 9, 1], [7, 22, .55], [19, 37, .3], [61, 83, .16]]) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE * across, v = y / SIZE * up, i = Math.floor(u), j = Math.floor(v), s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j)), at = (a: number, b: number) => random(a % across, b % up, across);
    // Folding the noise at its middle leaves sharp creases.
    height[y * SIZE + x] += weight * Math.abs((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t - .5) * 2;
  }
  return height;
}

/** The mineral grain under every bond, worked out once: a city lays four kinds of stone over it. */
let mineral: Uint8Array | undefined;
const grainOf = () => mineral ??= createStoneSurfaceData(SIZE).albedo.filter((_, i) => i % 4 === 0);

function lay(kind: keyof typeof BONDS, height: Float32Array, albedo: Uint8Array): void {
  const { across, up, joint, relief, tone } = BONDS[kind], grain = grainOf(), wide = SIZE / across, tall = SIZE / up;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const row = Math.floor(y / tall), along = (x + (row % 2) * wide / 2) % SIZE, block = Math.floor(along / wide);
    const u = along - block * wide, v = y - row * tall, edge = Math.min(u, wide - u, v, tall - v), face = Math.min(1, edge / (joint * 2));
    const hash = Math.imul(row * 31 + block * 17 + 7, 2654435761) >>> 24, i = y * SIZE + x, stone = grain[i];
    // Slates overlap downwards, so each one is thickest at its lower edge.
    height[i] = face * relief + (kind === 'slate' ? (1 - v / tall) * 1.6 : 0) + (stone - 224) * .002;
    const shade = Math.max(0, Math.min(255, 228 + (stone - 235) * .35 + (hash / 255 - .5) * tone * 2 - (1 - face) * 54));
    albedo.set([shade, shade, shade, 255], i * 4);
  }
}
function surface(kind: Masonry) {
  const height = kind === 'rock' ? rockHeight() : new Float32Array(SIZE * SIZE), albedo = new Uint8Array(SIZE * SIZE * 4), normal = new Uint8Array(albedo.length);
  if (kind === 'rock') height.forEach((h, i) => { const shade = Math.min(255, 158 + h * 62); albedo.set([shade, shade, shade, 255], i * 4); height[i] = h * 3.2; });
  else lay(kind, height, albedo);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const at = (u: number, v: number) => height[(v + SIZE) % SIZE * SIZE + (u + SIZE) % SIZE], dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1), length = Math.hypot(dx, dy, 1);
    normal.set([(.5 - dx / length * .5) * 255, (.5 - dy / length * .5) * 255, (.5 + .5 / length) * 255, 255], (y * SIZE + x) * 4);
  }
  return { albedo, normal };
}

/** White-city stonework with real joints. Meshes bring UVs in metres / MASONRY_METRES, and their tint as vertex or albedo colour. `like` is the same stone already made, to share its textures. */
export function createMasonry(scene: Scene, kind: Masonry, like?: PBRMaterial): PBRMaterial {
  const material = new PBRMaterial(`masonry-${kind}`, scene);
  material.roughness = kind === 'slate' ? .6 : .82; material.metallic = 0; material.environmentIntensity = .3;
  if (like) { material.albedoTexture = like.albedoTexture; material.bumpTexture = like.bumpTexture; return material; }
  const data = surface(kind);
  const texture = (bytes: Uint8Array, gamma: boolean) => {
    const result = RawTexture.CreateRGBATexture(bytes, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    // Rock repeats every 8 m instead of every 3.
    if (kind === 'rock') result.uScale = result.vScale = MASONRY_METRES / 8;
    result.gammaSpace = gamma; result.wrapU = result.wrapV = Texture.WRAP_ADDRESSMODE; result.anisotropicFilteringLevel = 8;
    return result;
  };
  material.albedoTexture = texture(data.albedo, true); material.bumpTexture = texture(data.normal, false);
  return material;
}
