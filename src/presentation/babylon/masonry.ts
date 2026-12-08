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
export type Masonry = keyof typeof BONDS;

function surface(kind: Masonry) {
  const { across, up, joint, relief, tone } = BONDS[kind], grain = createStoneSurfaceData(SIZE).albedo;
  const height = new Float32Array(SIZE * SIZE), albedo = new Uint8Array(SIZE * SIZE * 4), normal = new Uint8Array(albedo.length);
  const wide = SIZE / across, tall = SIZE / up;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const row = Math.floor(y / tall), along = (x + (row % 2) * wide / 2) % SIZE, block = Math.floor(along / wide);
    const u = along - block * wide, v = y - row * tall, edge = Math.min(u, wide - u, v, tall - v), face = Math.min(1, edge / (joint * 2));
    const hash = Math.imul(row * 31 + block * 17 + 7, 2654435761) >>> 24, i = y * SIZE + x, stone = grain[i * 4];
    // Slates overlap downwards, so each one is thickest at its lower edge.
    height[i] = face * relief + (kind === 'slate' ? (1 - v / tall) * 1.6 : 0) + (stone - 224) * .002;
    const shade = Math.max(0, Math.min(255, 228 + (stone - 235) * .35 + (hash / 255 - .5) * tone * 2 - (1 - face) * 54));
    albedo.set([shade, shade, shade, 255], i * 4);
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const at = (u: number, v: number) => height[(v + SIZE) % SIZE * SIZE + (u + SIZE) % SIZE], dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1), length = Math.hypot(dx, dy, 1);
    normal.set([(.5 - dx / length * .5) * 255, (.5 - dy / length * .5) * 255, (.5 + .5 / length) * 255, 255], (y * SIZE + x) * 4);
  }
  return { albedo, normal };
}

/** White-city stonework with real joints. Meshes bring UVs in metres / MASONRY_METRES, and their tint as vertex or albedo colour. */
export function createMasonry(scene: Scene, kind: Masonry): PBRMaterial {
  const data = surface(kind), material = new PBRMaterial(`masonry-${kind}`, scene);
  const texture = (bytes: Uint8Array, gamma: boolean) => {
    const result = RawTexture.CreateRGBATexture(bytes, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    result.gammaSpace = gamma; result.wrapU = result.wrapV = Texture.WRAP_ADDRESSMODE; result.anisotropicFilteringLevel = 8;
    return result;
  };
  material.albedoTexture = texture(data.albedo, true); material.bumpTexture = texture(data.normal, false);
  material.roughness = kind === 'slate' ? .6 : .82; material.metallic = 0; material.environmentIntensity = .3;
  return material;
}
