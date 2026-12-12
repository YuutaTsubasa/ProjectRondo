//
// Resolves a PortraitKey to portrait art. Mirrors the Godot `PortraitLibrary` stub: every key falls back to the
// neutral portrait until per-emotion art exists.
//
// The art is rendered from the knights' own 3D models by tools/portrait (no generated illustration), one set per
// knight, so a journey's portraits are always the knight it plays as.
//
import type { Hero } from '../../domain/hero';
import { PLAYER_HERO } from '../babylon/playerModel';

/** One knight's portraits: the standing figure the dialogue shows, and the face the stage HUD crops. */
type PortraitSet = { readonly stand: string; readonly face: string };

const NEUTRAL: Readonly<Record<Hero, PortraitSet>> = {
  male: { stand: '/portraits/knight-male-stand.webp', face: '/portraits/knight-male-face.webp' },
  female: { stand: '/portraits/knight-female-stand.webp', face: '/portraits/knight-female-face.webp' },
};

const byKey: Record<string, Readonly<Record<Hero, PortraitSet>>> = {};

const setFor = (key: string, hero: Hero): PortraitSet => (byKey[key] ?? NEUTRAL)[hero];

/** The dialogue's standing portrait for `key`, of the knight this journey plays as unless `hero` says otherwise. */
export const resolvePortrait = (key: string, hero: Hero = PLAYER_HERO): string => setFor(key, hero).stand;

/** The stage HUD's avatar: the knight's face, square, for the HUD to crop to its diamond. */
export const resolvePortraitFace = (hero: Hero = PLAYER_HERO): string => NEUTRAL[hero].face;

/** Every portrait file the game can ask for, for the asset checks. */
export const allPortraits = (): readonly string[] =>
  [...new Set([NEUTRAL, ...Object.values(byKey)].flatMap(sets => Object.values(sets).flatMap(set => [set.stand, set.face])))];
