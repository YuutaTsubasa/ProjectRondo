import male from '../../../public/models/knight-male.json';
import female from '../../../public/models/knight-female.json';
import type { Hero } from '../../domain/hero';
import type { SecondaryMotionSettings } from './secondaryMotion';

/** Runtime contract written by tools/player-model/import.mjs into each material's glTF extras. */
export interface PlayerMaterialSettings {
  readonly role: 'head' | 'body';
  /** COLOR_0 alpha is a local surface blend weight, not transparency. */
  readonly surfaceColorBlend?: boolean;
  /** Internal skin patch boundaries must not receive inverted-hull outlines. */
  readonly suppressOutline?: boolean;
  readonly shadeColorFactor: readonly [number, number, number];
  readonly shadingShiftFactor: number;
  readonly shadingToonyFactor: number;
  readonly giEqualizationFactor: number;
  readonly outlineWidthFactor: number;
  readonly outlineColorFactor: readonly [number, number, number];
}

type Receipt = typeof male;
/** The humanoid joints every knight's import receipt names. */
export type PlayerBone = keyof Receipt['boneMap'];

function modelOf(receipt: Receipt, file: string, height: number) {
  return {
    /** Content hash changes the fetch URL on every successful re-import. */
    url: `/models/${file}?v=${receipt.outputSha256.slice(0, 12)}`,
    /** Standing height, hair included, in world units. */
    height,
    boneMap: receipt.boneMap as Readonly<Record<PlayerBone, string>>,
    facingYaw: Math.PI,
    /** Half-width of the soft blue dash sheath, in world units. */
    trailRadius: 0.16,
    /** Animated chest joint from this derivative's import receipt. */
    trailTorsoNode: receipt.boneMap.chest,
    /** Side-plate roll constraints and springs the importer kept from the VRM extensions. */
    secondaryMotion: receipt.secondaryMotion as SecondaryMotionSettings,
  } as const;
}
export type PlayerModel = ReturnType<typeof modelOf>;

/**
 * The two knights a new journey can start as. Heights are the top of the head in metres: the
 * model is scaled to it, so lowering a knight's head (vrm-model rounds 9-11: male 25 mm, female 20 mm;
 * round 17 shrank the female's head to 88%, another 33.4 mm off the top: 1.680 -> 1.647 model units)
 * lowers the height too, keeping the body, stride and sword the size they were tuned at.
 */
export const PLAYER_MODELS: Readonly<Record<Hero, PlayerModel>> = {
  male: modelOf(male, 'knight-male.glb', 1.87),
  female: modelOf(female as Receipt, 'knight-female.glb', 1.764),
};

/**
 * The knight this journey plays as, read by every level and portrait when it loads its player. The app sets it
 * from the save before any of them load, and again when a new journey picks its knight (setPlayerHero).
 */
export let PLAYER_MODEL: PlayerModel = PLAYER_MODELS.male;
export let PLAYER_HERO: Hero = 'male';
export function setPlayerHero(hero: Hero): void { PLAYER_HERO = hero; PLAYER_MODEL = PLAYER_MODELS[hero]; }

/** The sword modelled at the knight's hip (the `HipSword` mesh, or one of its glTF primitives). */
export function isHipSword(node: { readonly name: string; readonly parent?: { readonly name: string } | null }): boolean {
  return /^HipSword(_primitive\d+)?$/.test(node.name) || node.parent?.name === 'HipSword';
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};

/** Fail before adapting any material if the generated asset has lost its role or shader parameters. */
export function readPlayerMaterial(metadata: unknown): PlayerMaterialSettings {
  const value = record(record(record(metadata).gltf).extras).playerMaterial;
  const data = record(value);
  if (data.role !== 'head' && data.role !== 'body') throw new Error('Missing or invalid playerMaterial.role');
  const scalar = (name: string, min: number, max: number) => {
    const number = data[name];
    if (typeof number !== 'number' || !Number.isFinite(number) || number < min || number > max) {
      throw new Error(`Invalid playerMaterial.${name}`);
    }
    return number;
  };
  const color = (name: string): readonly [number, number, number] => {
    const rgb = data[name];
    if (!Array.isArray(rgb) || rgb.length !== 3 || rgb.some((n: unknown) =>
      typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1)) {
      throw new Error(`Invalid playerMaterial.${name}`);
    }
    return [rgb[0], rgb[1], rgb[2]];
  };
  return {
    role: data.role,
    surfaceColorBlend: data.surfaceColorBlend === true,
    suppressOutline: data.suppressOutline === true,
    shadeColorFactor: color('shadeColorFactor'),
    shadingShiftFactor: scalar('shadingShiftFactor', -1, 1),
    shadingToonyFactor: scalar('shadingToonyFactor', 0, 1),
    giEqualizationFactor: scalar('giEqualizationFactor', 0, 1),
    outlineWidthFactor: scalar('outlineWidthFactor', 0, 1),
    outlineColorFactor: color('outlineColorFactor'),
  };
}
