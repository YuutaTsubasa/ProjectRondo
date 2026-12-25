import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { CameraView } from '../../babylon/followCamera';
import type { KnightMotionSample } from '../../babylon/knight';
import type { FolkModel } from '../../city/folkFigure';
import type { SoundCue } from '../../../domain/audio/soundCue';
import type { MinigameId, MinigameResult } from '../../../domain/minigames/minigame';
import { deviceInput, setGameButtons } from '../../input/deviceInput';
import { loadUnitModel, type TownModel } from '../../city/townModels';

/**
 * The towns' games are played in the world, as beach volleyball is: an arena built in the town, the knight (or a
 * double of it) playing there, and a camera of the game's own. Each game is a pure simulation in the domain
 * (metres and seconds) and one of these in presentation, which builds the arena, reads the controls, steps the
 * simulation and poses the scene from it.
 */

/** What the score panel shows while a game runs; `call` is a short line flashed in the middle. */
export interface TownGameHud { readonly score: string; readonly status: string; readonly call?: string }

/** Where a game's reports go. */
export interface TownGameSession {
  hud(hud: TownGameHud): void;
  /** Once, when a game ends. */
  finish(result: MinigameResult): void;
}

/** What the region lends a game. */
export interface TownGameHost {
  readonly scene: Scene;
  readonly folkModels: readonly FolkModel[];
  playCue(cue: SoundCue): void;
  /** Ground height in the region at a point. */
  ground(x: number, z: number): number;
  /**
   * A second knight, loaded on first call and hidden until enabled: its node's origin is the capsule centre,
   * `CAPSULE_HALF` above the soles, as the walking knight's is. Its animation reads `motion` every frame.
   */
  knight(name: string, motion: () => KnightMotionSample): Promise<TransformNode>;
  /** The walking knight's capsule centre, for a game played on foot. */
  playerPosition(): { readonly x: number; readonly y: number; readonly z: number };

  /** Adds meshes made after the game was built (a prop's model, once it loads) to the region's shadow casters. */
  castShadows(...meshes: readonly AbstractMesh[]): void;
}

/** The game props among the continent's Tripo models (`public/continent`, packed by tools/continent/import-glb.py). */
export const GAME_PROPS = ['dirt-bike', 'snowman', 'snow-wall', 'inn-stove', 'cactus', 'desert-rocks', 'snow-pine', 'glow-mushrooms'] as const;
export type GameProp = (typeof GAME_PROPS)[number];

/**
 * Swaps a game's plain stand-ins for one of the continent's Tripo props once its model loads: `place` puts the
 * model where the stand-ins stand and returns what it made, which then casts shadows, and the stand-ins are
 * hidden. Until then, or if the model never loads, the stand-ins are what is seen. Solids are never stand-ins:
 * the props only look; collision stays on the plain shapes.
 */
export function dressWithProp(host: TownGameHost, kind: GameProp, standIns: readonly AbstractMesh[], place: (model: TownModel) => readonly AbstractMesh[]): void {
  loadUnitModel(host.scene, `/continent/${kind}.glb`, kind).then(model => {
    if (host.scene.isDisposed) return;
    host.castShadows(...place(model));
    for (const mesh of standIns) mesh.setEnabled(false);
  }).catch((error: unknown) => console.warn(`The ${kind} prop did not load; its stand-ins stay`, error));
}

export interface TownGame {
  readonly id: MinigameId;
  readonly casters: readonly AbstractMesh[];
  readonly receivers: readonly AbstractMesh[];
  /**
   * The game's camera, or null for a game played on foot: then the walking knight stays, moves as ever and the
   * follow camera keeps it; otherwise the walking knight is hidden and held, and a double plays.
   */
  readonly view: CameraView | null;
  /** For a game on foot: where the knight is put when it starts, and the way it faces. */
  readonly startAt?: { readonly point: { readonly x: number; readonly y: number; readonly z: number }; readonly facing: { readonly x: number; readonly z: number } };
  /** The middle of the arena: shadows are cast round it while playing. */
  readonly centre: { readonly x: number; readonly y: number; readonly z: number };
  readonly playing: boolean;
  /** Begins a game from the start; calling it again starts over. */
  start(session: TownGameSession): void;
  stop(): void;
  /** Holds the controls back, as while paused, without ending the game. */
  suspend(on: boolean): void;
  update(dt: number): void;
}

export const flat = (scene: Scene, name: string, hex: string, glow = 0, alpha = 1) => {
  const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black(); m.emissiveColor = m.diffuseColor.scale(glow);
  if (alpha < 1) m.alpha = alpha;
  return m;
};

/**
 * The controls a town game reads: a direction, and two buttons. Keyboard: WASD or the arrows; `act` is J, Enter or
 * E; `alt` is Space or K. Pad (the volley mapping): the left stick, `act` X or B, `alt` A. Touch: the stick and two
 * buttons, labelled for the game.
 */
export interface GameControls {
  /** -1..1 each: `x` to the right, `y` forward (up the screen). */
  move(): { x: number; y: number };
  held(button: 'act' | 'alt'): boolean;
  /** Whether the button went down since the last call for it. */
  pressed(button: 'act' | 'alt'): boolean;
  /** Turns the controls on for a new game, deaf for a moment to the press that started it. */
  begin(): void;
  /** On while the game runs and is not paused. */
  setEnabled(on: boolean): void;
  dispose(): void;
}
/** Seconds a new game ignores its buttons: the press that starts it is often one of them. */
export const START_DEAF = .2;
const KEYS = { up: ['w', 'arrowup'], down: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'], act: ['j', 'enter', 'e'], alt: [' ', 'k'] } as const;

export function createGameControls(labels: readonly [act: string, alt: string], options: { readonly pad?: boolean } = {}): GameControls {
  const held = new Set<string>(), edges = { act: false, alt: false };
  let enabled = false, deafUntil = 0;
  const press = (button: 'act' | 'alt') => { if (performance.now() / 1000 >= deafUntil) edges[button] = true; };
  const named = (key: string) => (Object.keys(KEYS) as (keyof typeof KEYS)[]).find(name => (KEYS[name] as readonly string[]).includes(key));
  const keydown = (event: KeyboardEvent) => {
    if (!enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('button,input,select,textarea')) return; // the panel's buttons keep their keys
    const key = event.key.toLowerCase(), name = named(key);
    if (!name) return;
    event.preventDefault();
    if (!event.repeat && !held.has(key) && (name === 'act' || name === 'alt')) press(name);
    held.add(key);
  };
  const keyup = (event: KeyboardEvent) => { held.delete(event.key.toLowerCase()); }, release = () => held.clear();
  window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', release);
  // A game on foot keeps the walking knight's own pad mapping; the others take the volley one.
  const owner = options.pad === false ? null : deviceInput.registerGameplay(false, false, false, false, true);
  const stopActions = deviceInput.onAction(action => { if (enabled) press(action === 'attack' ? 'act' : 'alt'); });
  const any = (keys: readonly string[]) => keys.some(k => held.has(k));
  return {
    move() {
      const stick = owner ? deviceInput.axis() : { x: 0, y: 0 };
      if (!enabled) return { x: 0, y: 0 };
      const x = (any(KEYS.right) ? 1 : 0) - (any(KEYS.left) ? 1 : 0) + stick.x, y = (any(KEYS.up) ? 1 : 0) - (any(KEYS.down) ? 1 : 0) + stick.y;
      return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
    },
    held(button) {
      if (!enabled) return false;
      const pad = owner ? deviceInput.held() : new Set();
      return any(KEYS[button]) || pad.has(button === 'act' ? 'attack' : 'jump');
    },
    pressed(button) { const was = edges[button]; edges[button] = false; return enabled && was; },
    begin() { edges.act = edges.alt = false; deafUntil = performance.now() / 1000 + START_DEAF; this.setEnabled(true); },
    setEnabled(on) {
      if (on === enabled) return;
      enabled = on; held.clear(); edges.act = edges.alt = false;
      owner?.setEnabled(on); setGameButtons(on && owner ? labels : null);
    },
    dispose() { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', release); stopActions(); owner?.dispose(); if (enabled) setGameButtons(null); },
  };
}

/** A knight motion sample at rest, to build others from. */
export const STILL: KnightMotionSample = { planarSpeed: 0, verticalSpeed: 0, airborne: false, homing: false, homingEntrySeconds: null, bounced: false };
