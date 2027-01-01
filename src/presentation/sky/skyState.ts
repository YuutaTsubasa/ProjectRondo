import type { Scene } from '@babylonjs/core/scene';

/** The most street lamps that light the stone round them at once. */
export const LIT_LAMPS = 8;
/** The most bursts the sea mirrors at once. */
export const MIRRORED = 4;

/** What the shaders of a scene need to know of its sky, written by the day and read as materials bind. */
export interface SkyState {
  /** The sea's own colour as a share of its colour by day, and how strongly sun or moon glitter on it. */
  sea: [r: number, g: number, b: number, glitter: number];
  /** The way to the sun or the moon, and how strongly a low sun lays its road of light on the sea. */
  orb: [x: number, y: number, z: number, road: number] | null;
  /** The colour of that light on the sea. */
  glint: [r: number, g: number, b: number];
  /** How far lamps and windows are lit. */
  lamps: number;
  /** The nearest lamps' lanterns: x, y, z and strength each. */
  readonly near: Float32Array;
  /** Open bursts: x, y, z and size each, and their light. */
  readonly bursts: Float32Array;
  readonly burstLight: Float32Array;
}
const states = new WeakMap<Scene, SkyState>();
/** A scene's sky as the shaders see it. One that no day passes over stays in full daylight. */
export function skyState(scene: Scene): SkyState {
  let state = states.get(scene);
  if (!state) states.set(scene, state = { sea: [1, 1, 1, 1], orb: null, glint: [1, .95, .82], lamps: 0, near: new Float32Array(LIT_LAMPS * 4), bursts: new Float32Array(MIRRORED * 4), burstLight: new Float32Array(MIRRORED * 4) });
  return state;
}
