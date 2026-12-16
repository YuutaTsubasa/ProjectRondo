import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

import { createFollowCamera, type FollowCamera, type FollowCameraConfig } from './followCamera';
import type { GroundHeight } from './groundHeight';
import { createInput, type InputState } from './input';
import { createPlayer, type Player } from './playerController';
import { loadKnight, driveKnightAnimation, type Knight, type KnightMotionSample } from './knight';
import type { Shadows } from './shadows';
import type { Crystals } from './crystals';
import type { MovementConfig } from '../../domain/hub/character/movementConfig';

export interface CharacterRigOptions {
  readonly canvas: HTMLCanvasElement;
  /** How this level makes its shadow generator, and the only way a light reaches the rig at all —
   *  each level closes over its own sun here, so the rig never needs to be handed one. */
  readonly makeShadows: (camera: Camera) => Shadows;
  readonly groundHeight: GroundHeight;
  readonly spawn: Vector3;
  readonly crystals: Crystals;
  /**
   * Whether this level's camera tightens its vertical follow through a fast descent — see
   * `FollowCameraConfig.descentFollow`, which has the arithmetic. Stated by every level rather
   * than defaulted, because the answer is a fact about the level's drops and its crystals, and a
   * level that inherits it silently is a level nobody decided it for.
   */
  readonly descentFollow: boolean;
  /** Optional per-level tuning, copied by the player so other scenes retain their defaults. */
  readonly movement?: Partial<MovementConfig>;
  /** Initial heading around the player; existing levels retain zero. */
  readonly initialYaw?: number;
    readonly interact?: boolean;
    /** The overworld dash (held F/L, pad B/RB, touch 衝刺). Off unless asked for. */
    readonly dash?: boolean;
  readonly cameraFraming?: Partial<Pick<FollowCameraConfig, 'distance' | 'height' | 'aimHeight' | 'initialPitch' | 'nearPlane'>>;
}

export interface CharacterRig {
  readonly follow: FollowCamera;
  readonly shadows: Shadows;
  readonly player: Player;
  readonly knight: Knight;
  readonly readMotion: () => KnightMotionSample;
  /** The movement stick as it is held: x right, y forward, relative to the camera. */
  readonly axis: () => { x: number; y: number };
  /**
   * Suspends (on=true) or resumes (on=false) gameplay input and camera look.
   *
   * A rig is born SUSPENDED — see {@link createCharacterRig} — so whoever owns the level has to
   * resume it once that level is the one on screen. Resuming restores the keyboard and the camera's
   * look, but not pointer lock, which cannot be re-taken from code; `followCamera.setEnabled` has
   * the reason and what the player does instead.
   */
  suspendInput(on: boolean): void;
  /** Stops (on=true) only the character's own input, so something else can use the camera. */
  holdMovement(on: boolean): void;
  /**
   * Releases everything the rig holds that is not the scene's — see {@link releaseRig}, which is
   * literally this function: a finished rig and a rig that threw halfway through being built are
   * torn down by the same call over the same bag.
   *
   * **The scene's physics engine has to still be alive when this runs** — the controller releases
   * its Havok handles through it. `levelTeardown.ts` is what holds both levels to that order.
   */
  dispose(): void;
}

/**
 * The pieces of a rig that the scene does not own, collected as the build makes them.
 *
 * Optional for the reason `levelTeardown.ts`'s `LevelParts` gives one level up: this is filled in
 * *during* a build, and the build can reject before it is full — {@link buildCharacterRig}'s
 * `await loadKnight` is a network fetch, and by the time it runs all three of these exist.
 */
interface RigPieces {
  input?: InputState;
  follow?: FollowCamera;
  player?: Player;
  knight?: Knight;
  stopAnimation?: () => void;
}

/**
 * Releases whatever of a rig has been made: the knight's two frame-loop subscriptions, the input
 * listeners, the camera's, and the Havok character controller (see {@link Player.dispose}, which is
 * the one of these `scene.dispose()` cannot reach at all).
 *
 * **Three frame-loop subscriptions come off here, and the knight's two go first**, because they read
 * pieces released below in this same function — the animation observer calls `readMotion`, which
 * reads `player.motion`, and the foot plant reads the player root. The camera's comes off with
 * `pieces.follow?.dispose()` further down, which is still ahead of `player.dispose()`: `place` reads the
 * root and the ground field, so what it must not outlive is the player and the scene rather than
 * anything between. `disposeLevel` disposes the scene on the next line, so no frame ever runs in
 * between and none of this order is load-bearing today; it is written this way so that it is still
 * right if one ever does.
 *
 * One function for the finished rig and the half-built one both, for the reason `levelTeardown.ts`
 * gives one level up: an order written out twice is an order that drifts. It is called from
 * {@link CharacterRig.dispose} and from {@link createCharacterRig}'s `catch`.
 */
function releaseRig(pieces: RigPieces): void {
  pieces.stopAnimation?.();
  pieces.knight?.release();
  pieces.input?.dispose();
  pieces.follow?.dispose();
  pieces.player?.dispose();
}

/**
 * The character both scenes need, in the order Babylon requires it built.
 *
 * `makeShadows` is a callback rather than a ready-made `Shadows` because of a constraint
 * `hubScene.ts` documented first: Babylon 9 keys shadow generators by camera, so the generator has
 * to be created after this camera exists and before the level registers a single caster. Handing the
 * rig a `Shadows` would mean the caller had already made a camera, and there is only one camera.
 * Handing the level the callback's result keeps the whole ordering rule in one file instead of in
 * two files' memories.
 *
 * `crystals` is the one piece of level content that has to exist first, because `createPlayer` takes
 * it. That is affordable only because `crystals.ts` registers no shadow casters — see its own doc —
 * so the level can place crystals before any shadows exist.
 *
 * **The rig comes back suspended, and the level's owner resumes it.** `App.svelte` builds the
 * incoming level while the outgoing one is still the scene being rendered, so for the length of a
 * load two rigs exist at once, and both bind their listeners to the same window and the same canvas.
 * The new level's *scene* cannot act in that window — nothing renders it, so none of its observers
 * run — but its DOM listeners can, and enabled from birth they would: a click on the canvas would
 * hand pointer lock to a camera nobody can see, mouse movement would steer it, and a key held when
 * the swap commits would already be down in a level the player has not been shown yet. Starting
 * suspended closes that window, and it closes it for a build that never finishes too, whose
 * listeners outlive the failure.
 *
 * **A rig that rejects releases what it had made, and it has to be this function that does it.** The
 * level's `parts.rig` (`levelTeardown.ts`) is assigned from this function's *return value*, so a
 * rejection reaches the level with that field still empty — `disposeLevel` would then dispose the
 * scene alone, and everything below would be left behind. It is not a hypothetical corner: the three
 * pieces are all made before `await loadKnight`, and for the tower the knight's GLB is the only
 * rejection left (`loadHavok` is cached page-wide by then), so the retryable failed entry the whole
 * teardown exists for is *exactly* this path. Left to the level it would leak six DOM listeners —
 * inert, since the rig is born suspended, but attached — and, unrecoverably, the
 * `PhysicsCharacterController`'s Havok handles, because by then the scene and its physics plugin are
 * gone and there is nothing left to release them through.
 */
export async function createCharacterRig(
  scene: Scene, options: CharacterRigOptions,
): Promise<CharacterRig> {
  const pieces: RigPieces = {};
  try {
    return await buildCharacterRig(scene, pieces, options);
  } catch (err) {
    // Before the level's own `catch` disposes the scene, which is what makes the controller's Havok
    // release possible at all — see `releaseRig` above and `levelTeardown.ts` for that ordering.
    releaseRig(pieces);
    throw err;
  }
}

/** The rig's actual construction, split off only so {@link createCharacterRig} can wrap it in the
 *  release above without indenting the whole body inside a `try` — the same shape, and for the same
 *  reason, as the two scene builders. `pieces` is filled in as the build goes, so the failure path
 *  releases exactly what exists. */
async function buildCharacterRig(
  scene: Scene, pieces: RigPieces, options: CharacterRigOptions,
): Promise<CharacterRig> {
  const root = new TransformNode('player', scene);
  // Seeded before the camera binds to it, and that order is the whole point. `createFollowCamera`
  // registers the first of the frame's observers and places itself from wherever the target is, so
  // the seed it takes on the level's first frame is whatever `root` holds at this line — while the
  // player's own observer, the one thing that ever writes `root` from the capsule, is registered
  // below and does not run until after it. A root left at the origin therefore opens a level with one
  // frame framed on the world origin at floor level and then eases to the spawn at
  // `verticalSmoothing` — the same stale-transform glide `FollowCamera.snap()` and `Player.teleport`
  // point 4 exist to stop at a respawn, over a spawn-sized displacement and with nothing calling
  // `snap()` on a fresh build. `createPlayer` below seeds its own `visualY` from this same vector;
  // this is the transform half of that seed, in the same breath, for the same reason.
  root.position.copyFrom(options.spawn);
  const follow = createFollowCamera(
    scene, root, options.canvas, options.groundHeight, options.descentFollow, options.initialYaw, options.cameraFraming);
  pieces.follow = follow;
  scene.activeCamera = follow.camera;
  const shadows = options.makeShadows(follow.camera);

  const input = createInput({canvas:options.canvas,camera:true,interact:options.interact,dash:options.dash});
  pieces.input = input;
  // Suspended from here, not from the `return` below: everything after this line can await — the
  // knight's GLB alone is most of a second — and the listeners are already bound by now. See this
  // function's doc for what would be live during that wait. The camera half is not here to release
  // pointer lock -- on a swap the outgoing level released it before `build()` was even called, and
  // on the first build there is none -- it is here to stop the mouse-move steering and the click.
  input.setEnabled(false);
  follow.setEnabled(false);
  const player = createPlayer(scene, root, follow, input, options.crystals, options.spawn, options.movement);
  pieces.player = player;
  const readMotion = (): KnightMotionSample => {
    const v = player.motion.velocity;
    return {
      planarSpeed: Math.hypot(v.x, v.z),
      verticalSpeed: v.y,
      airborne: player.airborne,
      homing: player.motion.homing !== null,
      homingEntrySeconds: player.homingEntrySeconds,
      bounced: player.homingBounced,
      airJumped: player.airJumped,
      swordSeconds: player.swordSeconds,
      dashing: player.dashing,
    };
  };
  const knight = await loadKnight(scene, root, shadows, options.groundHeight);
  pieces.knight = knight;
  pieces.stopAnimation = driveKnightAnimation(scene, knight, readMotion, () => ({
    walk: player.config.maxSpeed,
    run: player.config.runSpeed,
    // Up and back down under the domain's own gravity — the flat-ground airtime the jump clip fills.
    airtime: (2 * player.config.jumpSpeed) / player.config.gravity,
  }));

  let suspended = true, held = false;
  return {
    follow, shadows, player, knight, readMotion, axis: () => input.axis(),
    suspendInput: (on: boolean) => { suspended = on; input.setEnabled(!on && !held); follow.setEnabled(!on); },
    holdMovement: (on: boolean) => { held = on; input.setEnabled(!suspended && !on); },
    // The same call the `catch` above makes, over the same `pieces` — a finished rig and a rejected
    // one cannot be released in two different orders, for `levelTeardown.ts`'s reason.
    dispose: () => releaseRig(pieces),
  };
}
