import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { CameraView } from '../../babylon/followCamera';
import type { KnightMotionSample } from '../../babylon/knight';
import { CAPSULE_HALF } from '../../babylon/capsule';
import { TOWNS } from '../../../domain/continent/continent';
import { TENNIS, createTennis, stepTennis, tennisHud, tennisResult, type TennisEvent, type TennisState } from '../../../domain/minigames/fairyTennis';
import type { SoundCue } from '../../../domain/audio/soundCue';
import { STILL, createGameControls, flat, type TownGame, type TownGameHost, type TownGameSession } from './townGame';

const FRAME = 1 / 60;
const SOUNDS: Record<TennisEvent, SoundCue> = { hit: 'game.tennis.hit', 'fairy-hit': 'game.tennis.hit', bounce: 'game.tennis.bounce', point: 'game.tennis.point', lost: 'ui.back', net: 'game.tennis.net' };

/**
 * Where the court lies: across the south of 妖精村's square, the great tree to its north. The knight's baseline is
 * the west end (+X), the pennant by its north-west corner; the fairy plays from the east (-X). Court `a` runs east, `l` to the knight's
 * right, which is south.
 */
const town = TOWNS.find(t => t.id === 'fairy-village')!;
export const TENNIS_COURT = { x: town.x, z: town.z - 18.5, west: town.x + TENNIS.net } as const;
const toWorld = (a: number, l: number, h: number, floor: number) => new Vector3(TENNIS_COURT.west - a, floor + h, TENNIS_COURT.z - l);

export function createFairyTennis(host: TownGameHost): TownGame {
  const { scene } = host, casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [];
  const floor = host.ground(TENNIS_COURT.x, TENNIS_COURT.z), mid = TENNIS.length / 2;
  // The court: a lawn a little proud of the paving, white lines, and a net.
  const lawn = CreateBox('tennis-lawn', { width: TENNIS.length + 8, height: .06, depth: TENNIS.halfWidth * 2 + 5 }, scene);
  lawn.position.set(TENNIS_COURT.x, floor + .03, TENNIS_COURT.z); lawn.material = flat(scene, 'tennis-lawn', '#4f9a4a', .08); lawn.isPickable = false; receivers.push(lawn);
  const chalk = flat(scene, 'tennis-chalk', '#f6f3e4', .35), lineY = floor + .065;
  const line = (a0: number, l0: number, a1: number, l1: number) => {
    const m = CreateBox('tennis-line', { width: Math.abs(a1 - a0) + .08, height: .01, depth: Math.abs(l1 - l0) + .08 }, scene);
    const c = toWorld((a0 + a1) / 2, (l0 + l1) / 2, 0, lineY); m.position.copyFrom(c); m.material = chalk; m.isPickable = false; receivers.push(m);
  };
  const w = TENNIS.halfWidth, service = 5.5;
  line(0, -w, 0, w); line(TENNIS.length, -w, TENNIS.length, w); line(0, -w, TENNIS.length, -w); line(0, w, TENNIS.length, w);
  line(mid - service, -w, mid - service, w); line(mid + service, -w, mid + service, w); line(mid - service, 0, mid + service, 0);
  const postMaterial = flat(scene, 'tennis-post', '#7a5a3a', .05);
  for (const side of [-1, 1]) {
    const post = CreateCylinder('tennis-post', { height: TENNIS.netHeight + .1, diameter: .12, tessellation: 10 }, scene);
    post.position.copyFrom(toWorld(mid, side * (w + .5), (TENNIS.netHeight + .1) / 2, floor)); post.material = postMaterial; post.isPickable = false; casters.push(post);
    new PhysicsAggregate(post, PhysicsShapeType.CYLINDER, { mass: 0 }, scene);
  }
  const netMaterial = flat(scene, 'tennis-net', '#1d2f45', 0, .4); netMaterial.backFaceCulling = false;
  const net = CreateBox('tennis-net', { width: .03, height: TENNIS.netHeight - .1, depth: w * 2 + 1 }, scene);
  net.position.copyFrom(toWorld(mid, 0, (TENNIS.netHeight - .1) / 2 + .05, floor)); net.material = netMaterial; net.isPickable = false;
  new PhysicsAggregate(net, PhysicsShapeType.BOX, { mass: 0 }, scene);
  const tape = CreateBox('tennis-net-tape', { width: .05, height: .07, depth: w * 2 + 1 }, scene);
  tape.position.copyFrom(toWorld(mid, 0, TENNIS.netHeight - .03, floor)); tape.material = flat(scene, 'tennis-tape', '#ffffff', .3); tape.isPickable = false; casters.push(tape);
  // Glowing mushrooms at the corners, the village's lamps.
  const stem = flat(scene, 'tennis-mushroom-stem', '#efe6d2', .2), cap = flat(scene, 'tennis-mushroom-cap', '#7fd8f0', .7);
  for (const [a, l] of [[-2.5, -w - 2], [-2.5, w + 2], [TENNIS.length + 2.5, -w - 2], [TENNIS.length + 2.5, w + 2], [mid, -w - 2.2], [mid, w + 2.2]]) {
    const s = CreateCylinder('tennis-mushroom', { height: .9, diameterTop: .14, diameterBottom: .22, tessellation: 8 }, scene);
    s.position.copyFrom(toWorld(a, l, .45, floor)); s.material = stem; s.isPickable = false;
    const c = CreateSphere('tennis-mushroom-cap', { diameter: .8, slice: .5, segments: 10 }, scene);
    c.position.copyFrom(toWorld(a, l, .88, floor)); c.material = cap; c.isPickable = false; casters.push(s, c);
  }

  // The fairy: a petal dress, a head of mint hair, glass wings and a little racket.
  const fairy = new TransformNode('tennis-fairy', scene);
  const body = CreateCylinder('tennis-fairy-dress', { height: .62, diameterTop: .08, diameterBottom: .5, tessellation: 12 }, scene);
  body.material = flat(scene, 'tennis-fairy-dress', '#ff9ccf', .25); body.parent = fairy; body.position.y = .31;
  const head = CreateSphere('tennis-fairy-head', { diameter: .3, segments: 12 }, scene);
  head.material = flat(scene, 'tennis-fairy-skin', '#ffe2c8', .2); head.parent = fairy; head.position.y = .76;
  const hair = CreateSphere('tennis-fairy-hair', { diameter: .34, segments: 12, slice: .6 }, scene);
  hair.material = flat(scene, 'tennis-fairy-hair', '#9ff2d6', .35); hair.parent = fairy; hair.position.y = .8;
  const wingMaterial = flat(scene, 'tennis-fairy-wing', '#dff6ff', .8, .55); wingMaterial.backFaceCulling = false;
  const wings = [-1, 1].map(side => {
    const pivot = new TransformNode(`tennis-fairy-wing-${side}`, scene); pivot.parent = fairy; pivot.position.set(0, .55, 0);
    const wing = CreateDisc('tennis-fairy-wing', { radius: .32, tessellation: 16 }, scene);
    wing.material = wingMaterial; wing.parent = pivot; wing.scaling.set(1.35, .7, 1); wing.position.set(side * .32, .1, 0);
    return pivot;
  });
  const fairyArm = new TransformNode('tennis-fairy-arm', scene); fairyArm.parent = fairy; fairyArm.position.set(0, .5, .12);
  const rimMaterial = flat(scene, 'tennis-racket', '#f2c64a', .3);
  const rim = CreateTorus('tennis-fairy-racket', { diameter: .3, thickness: .03, tessellation: 16 }, scene);
  rim.material = rimMaterial; rim.parent = fairyArm; rim.position.set(.36, 0, 0); rim.rotation.x = Math.PI / 2;
  const handle = CreateCylinder('tennis-fairy-handle', { height: .2, diameter: .03 }, scene);
  handle.material = postMaterial; handle.parent = fairyArm; handle.position.set(.16, 0, 0); handle.rotation.z = Math.PI / 2;
  casters.push(body, head, hair, rim);
  const glow = flat(scene, 'tennis-ball', '#e6ff4a', .45);
  const ball = CreateSphere('tennis-ball', { diameter: .24, segments: 10 }, scene); ball.material = glow; ball.isPickable = false; casters.push(ball);
  const shade = flat(scene, 'tennis-ball-shadow', '#000000', 0, .25);
  const shadow = CreateDisc('tennis-ball-shadow', { radius: .16, tessellation: 16 }, scene); shadow.rotation.x = Math.PI / 2; shadow.material = shade; shadow.isPickable = false;
  for (const m of [body, head, hair, rim, handle, ball]) m.isPickable = false;

  const controls = createGameControls(['揮劍', '—']);
  scene.onDisposeObservable.add(() => controls.dispose());
  let pendingSwing = false, game: TennisState = createTennis(1), session: TownGameSession | null = null, playing = false, carry = 0, finished = false, lastHud = '', seconds = 0;
  let knight: TransformNode | null = null, motion: KnightMotionSample = STILL;
  const showPlay = (on: boolean) => { fairy.setEnabled(on); ball.setEnabled(on); shadow.setEnabled(on); knight?.setEnabled(on); };
  showPlay(false);

  const place = () => {
    const you = game.you, at = toWorld(you.a, you.l, 0, floor);
    if (knight) { knight.position.set(at.x, at.y + CAPSULE_HALF, at.z); knight.rotation.set(0, Math.PI / 2, 0); }
    const speed = game.phase === 'rally' ? Math.hypot(you.va, you.vl) : 0;
    motion = { ...STILL, planarSpeed: speed, swordSeconds: you.swing };
    const f = game.fairy, hover = TENNIS.fairyHover + Math.sin(seconds * 3) * .08;
    fairy.position.copyFrom(toWorld(f.a, f.l, hover, floor)); fairy.rotation.y = -Math.PI / 2;
    const flap = Math.sin(seconds * 26) * .6;
    wings[0].rotation.y = flap; wings[1].rotation.y = -flap;
    fairyArm.rotation.y = f.swing !== null ? -1.6 + f.swing / TENNIS.swing * 3.2 : -.3;
    const b = game.ball, p = toWorld(b.a, b.l, b.h + .12, floor);
    ball.position.copyFrom(p); shadow.position.set(p.x, floor + .07, p.z);
    const s = 1 / (1 + b.h * .25); shadow.scaling.set(s, s, s);
  };

  let eye: Vector3 | null = null;
  const view: CameraView = {
    turn() { /* fixed: behind the knight's baseline */ },
    zoom() { /* fixed framing */ },
    place(camera, dt) {
      const you = game.you, want = toWorld(Math.min(you.a, 4) - 7, you.l * .55, 3.9, floor);
      if (!eye) eye = want.clone(); else eye.addInPlace(want.subtract(eye).scale(1 - Math.exp(-4 * dt)));
      const aspect = scene.getEngine().getAspectRatio(camera);
      camera.fov = Math.min(1.7, Math.max(.85, 2 * Math.atan(Math.tan(.55) / aspect))); camera.minZ = .2;
      camera.position.copyFrom(eye); camera.setTarget(toWorld(11, you.l * .3, .3, floor));
    },
  };
  const report = () => {
    if (!session) return;
    const hud = tennisHud(game), key = JSON.stringify(hud);
    if (key !== lastHud) { lastHud = key; session.hud(hud); }
    const result = tennisResult(game);
    if (result && !finished) { finished = true; session.finish(result); if (result.grade !== 'C') host.playCue('stage.goal'); }
  };

  return {
    id: 'fairy-tennis', casters, receivers, view,
    centre: { x: TENNIS_COURT.x, y: floor, z: TENNIS_COURT.z },
    get playing() { return playing; },
    start(next) {
      session = next; game = createTennis(Date.now()); playing = true; pendingSwing = false; finished = false; carry = 0; eye = null; lastHud = '';
      controls.setEnabled(true); showPlay(true);
      if (!knight) void host.knight('tennis-knight', () => motion).then(node => { knight = node; node.setEnabled(playing); place(); });
      place(); report();
    },
    stop() { playing = false; session = null; controls.setEnabled(false); showPlay(false); },
    suspend(on) { controls.setEnabled(playing && !on); },
    update(dt) {
      if (!playing) return;
      seconds += dt; carry += dt;
      // A press waits for the next step, which a fast frame may not reach.
      const move = controls.move(); pendingSwing ||= controls.pressed('act');
      for (let steps = 0; carry >= FRAME && steps < 6; steps++) {
        carry -= FRAME;
        stepTennis(game, { x: move.x, y: move.y, swing: pendingSwing }, FRAME); pendingSwing = false;
        for (const event of game.events) host.playCue(SOUNDS[event]);
      }
      if (carry > FRAME) carry = 0;
      place(); report();
    },
  };
}
