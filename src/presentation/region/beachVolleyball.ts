import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { CameraView } from '../babylon/followCamera';
import type { KnightMotionSample } from '../babylon/knight';
import { CAPSULE_HALF } from '../babylon/capsule';
import { deviceInput } from '../input/deviceInput';
import { COURT, NO_INPUT, PX_PER_METRE, createBeachMatch, stepMatch, type BeachMatch, type VolleyEvent, type VolleyInput, type VolleyPlayer } from '../../domain/volleyball/beachMatch';
import { AI_SKILL, createBeachAi } from '../../domain/volleyball/beachAi';
import { BEACH_COURT, COURT_BED, COURT_FLOOR, COURT_HALF, courtToWorld } from '../../domain/volleyball/beachCourt';
import { createPlayAgainGate } from '../../domain/minigames/playAgain';
import { START_DEAF } from './townGames/townGame';
import { createFolkFigure, type FolkFigure, type FolkModel } from '../city/folkFigure';

/** What the overlay shows. */
export interface VolleyState { score: readonly [number, number]; target: number; phase: BeachMatch['phase']; winner: 0 | 1 | null; server: 0 | 1; /** Who won the last point. */ scorer: 0 | 1 | null }
export type VolleyCue = 'hit' | 'spike' | 'jump' | 'land' | 'score' | 'win' | 'whistle';

const FRAME = 1 / 60, POINTS = 11;
const MOVES = { forward: ['w', 'arrowup'], back: ['s', 'arrowdown'], left: ['a', 'arrowleft'], right: ['d', 'arrowright'] } as const;
const KEYS = { ...MOVES, jump: [' ', 'k'], hit: ['j', 'enter', 'l'] } as const;

const flat = (scene: Scene, name: string, hex: string, glow = 0) => {
  const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black(); m.emissiveColor = m.diffuseColor.scale(glow); return m;
};

/** The sand bed: a level top that slopes down on every side into the beach below. */
function sandBed(scene: Scene): Mesh {
  const top = COURT_FLOOR, foot = top - 2.6, spread = 3.2;
  const rings = [[COURT_BED.minX, COURT_BED.maxX, COURT_BED.minZ, COURT_BED.maxZ, top], [COURT_BED.minX - spread, COURT_BED.maxX + spread, COURT_BED.minZ - spread, COURT_BED.maxZ + spread, foot]];
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const sand = Color3.FromHexString('#f6e4b8'), damp = Color3.FromHexString('#e2c993');
  for (const [k, [x0, x1, z0, z1, y]] of rings.entries()) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
    positions.push(x, y, z); const c = k ? damp : sand; colors.push(c.r, c.g, c.b, 1);
  }
  indices.push(0, 2, 1, 0, 3, 2);
  for (let i = 0; i < 4; i++) { const a = i, b = (i + 1) % 4; indices.push(a, b, 4 + b, a, 4 + b, 4 + a); }
  const normals: number[] = []; VertexData.ComputeNormals(positions, indices, normals);
  if (normals[1] < 0) { for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]]; VertexData.ComputeNormals(positions, indices, normals); }
  const mesh = new Mesh('beach-court-bed', scene), data = new VertexData();
  data.positions = positions; data.indices = indices; data.normals = normals; data.colors = colors; data.applyToMesh(mesh);
  return mesh;
}

/** A beach ball: six coloured gores meeting at white caps. */
export function beachBall(scene: Scene): Mesh {
  const r = COURT.ballRadius / PX_PER_METRE, ball = CreateSphere('beach-ball', { diameter: r * 2, segments: 16 }, scene);
  const p = ball.getVerticesData(VertexBuffer.PositionKind)!, colors: number[] = [];
  const gores = ['#ff5a5a', '#ffd23f', '#4fa3ff', '#ffffff', '#43c46b', '#ff8a3d'].map(h => Color3.FromHexString(h));
  for (let i = 0; i < p.length; i += 3) {
    const c = Math.abs(p[i + 1]) > r * .86 ? Color3.White() : gores[Math.floor(((Math.atan2(p[i + 2], p[i]) / (Math.PI * 2) + 1) % 1) * 6)];
    colors.push(c.r, c.g, c.b, 1);
  }
  ball.setVerticesData(VertexBuffer.ColorKind, colors);
  return ball;
}

/**
 * A sand court on the beach, with a net, a ball and two of the townsfolk waiting by it. `start()` begins a match
 * to eleven against the computer, played from behind the near baseline: the world goes on around it. Once
 * `setHero` has a knight, the knight plays your side and the near townsperson steps away.
 */
/** World direction (unit x/z) of a player's dive, or null when not diving. */
export function diveHeading(p: Pick<VolleyPlayer, 'state' | 'diveA' | 'diveL'>): { x: number; z: number } | null {
  if (p.state !== 'dive') return null;
  const from = courtToWorld(0, 0, 0), to = courtToWorld(p.diveA, p.diveL, 0), x = to.x - from.x, z = to.z - from.z, n = Math.hypot(x, z);
  return n > 1e-6 ? { x: x / n, z: z / n } : null;
}

/** A townsfolk player's yaw (`FolkFigure.place`, which faces sin/cos of it): the net, or the way a dive goes. */
export function figureYaw(p: Pick<VolleyPlayer, 'side' | 'state' | 'diveA' | 'diveL'>): number {
  const dive = diveHeading(p);
  return dive ? Math.atan2(dive.x, dive.z) : p.side === 0 ? 0 : Math.PI;
}

/**
 * The knight's rotation. Its model faces local -z, so a yaw of π faces the net (north); in a dive it
 * turns the way the dive goes and pitches forward along it.
 */
export function heroRotation(p: Pick<VolleyPlayer, 'state' | 'diveA' | 'diveL'>): { x: number; y: number; z: number } {
  const dive = diveHeading(p);
  return dive ? { x: -1.1, y: Math.atan2(-dive.x, -dive.z), z: 0 } : { x: 0, y: Math.PI, z: 0 };
}

export function createBeachVolleyball(scene: Scene, models: readonly FolkModel[], onCue: (cue: VolleyCue) => void) {
  const casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [];
  const bed = sandBed(scene); bed.material = flat(scene, 'beach-court-sand', '#ffffff', .12); (bed.material as StandardMaterial).diffuseColor = Color3.White(); bed.useVertexColors = true;
  bed.isPickable = false; receivers.push(bed);
  new PhysicsAggregate(bed, PhysicsShapeType.MESH, { mass: 0, friction: .8 }, scene);
  // Lines: blue tape round the court and across under the net.
  const tape = flat(scene, 'beach-court-tape', '#2f74d0', .25), y = COURT_FLOOR + .012;
  const line = (x: number, z: number, w: number, d: number) => { const m = CreateBox('beach-court-line', { width: w, height: .02, depth: d }, scene); m.position.set(x, y, z); m.material = tape; m.isPickable = false; receivers.push(m); };
  const { x: cx, z: cz } = BEACH_COURT, { along, across } = COURT_HALF;
  line(cx - across, cz, .1, along * 2 + .1); line(cx + across, cz, .1, along * 2 + .1); line(cx, cz - along, across * 2, .1); line(cx, cz + along, across * 2, .1); line(cx, cz, across * 2, .06);
  // Net: two posts, a dark mesh and a white tape on top, as high as the game's net.
  const netTop = COURT_FLOOR + (COURT.ground - COURT.netTop) / PX_PER_METRE, postMaterial = flat(scene, 'beach-net-post', '#e9e4d6', .1);
  for (const side of [-1, 1]) {
    const post = CreateCylinder('beach-net-post', { height: netTop - COURT_FLOOR + .3, diameter: .14, tessellation: 10 }, scene);
    post.position.set(cx + side * (across + .6), (netTop + COURT_FLOOR + .3) / 2, cz); post.material = postMaterial; post.isPickable = false; casters.push(post);
    new PhysicsAggregate(post, PhysicsShapeType.CYLINDER, { mass: 0 }, scene);
  }
  const netMaterial = flat(scene, 'beach-net', '#1d2f45'); netMaterial.alpha = .38; netMaterial.backFaceCulling = false;
  const net = CreateBox('beach-net', { width: across * 2 + 1.2, height: 1, depth: .03 }, scene);
  net.position.set(cx, netTop - .5, cz); net.material = netMaterial; net.isPickable = false;
  const band = CreateBox('beach-net-tape', { width: across * 2 + 1.2, height: .08, depth: .05 }, scene);
  band.position.set(cx, netTop - .04, cz); band.material = flat(scene, 'beach-net-band', '#ffffff', .3); band.isPickable = false; casters.push(band);
  const ball = beachBall(scene); ball.material = flat(scene, 'beach-ball', '#ffffff', .22); (ball.material as StandardMaterial).diffuseColor = Color3.White(); ball.useVertexColors = true;
  ball.isPickable = false; casters.push(ball);
  const shadow = CreateCylinder('beach-ball-shadow', { height: .01, diameter: .7, tessellation: 20 }, scene);
  const shade = flat(scene, 'beach-ball-shadow', '#000000'); shade.alpha = .22; shadow.material = shade; shadow.isPickable = false;

  const figures: [FolkFigure, FolkFigure] = [createFolkFigure(scene, models[0], 'beach-player-0'), createFolkFigure(scene, models[1], 'beach-player-1')];
  for (const f of figures) { f.show(true); casters.push(...f.meshes); }

  // Your side is played by the knight once it has loaded (`setHero`); until then, by the near townsperson.
  let hero: TransformNode | null = null;
  let heroMotion: KnightMotionSample = { planarSpeed: 0, verticalSpeed: 0, airborne: false, homing: false, homingEntrySeconds: null, bounced: false };
  let match = createBeachMatch(POINTS), ai = createBeachAi(1, AI_SKILL.normal), playing = false, carry = 0, strides = [0, 0];
  let listener: ((state: VolleyState) => void) | null = null, lastReport = '';
  const again = createPlayAgainGate(); let deafUntil = 0;
  const held = new Set<string>(); let pressed = { jump: false, hit: false };
  const isKey = (keys: readonly string[], key: string) => keys.includes(key);
  const keydown = (event: KeyboardEvent) => {
    if (!playing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('button,input,select,textarea')) return; // The overlay's buttons keep their keys.
    const key = event.key.toLowerCase();
    if (!Object.values(KEYS).some(keys => isKey(keys, key))) return;
    event.preventDefault();
    if (performance.now() / 1000 < deafUntil && !Object.values(MOVES).some(keys => isKey(keys, key))) return;
    if (!event.repeat) { if (isKey(KEYS.jump, key)) pressed.jump = true; if (isKey(KEYS.hit, key)) pressed.hit = true; }
    held.add(key);
  };
  const keyup = (event: KeyboardEvent) => { held.delete(event.key.toLowerCase()); }, release = () => held.clear();
  window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', release);
  // Gamepad and touch: the hub's volley mode turns A into jump and X/B into hit, the touch buttons likewise.
  const padOwner = deviceInput.registerGameplay(false, false, false, false, true);
  const stopActions = deviceInput.onAction(action => {
    if (!playing) return;
    if (match.phase === 'over') { if (listener && again.open()) start(listener); return; }
    if (performance.now() / 1000 < deafUntil) return;
    if (action === 'jump') pressed.jump = true; else pressed.hit = true;
  });
  scene.onDisposeObservable.add(() => { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', release); stopActions(); padOwner.dispose(); });

  const anyHeld = (keys: readonly string[]) => keys.some(k => held.has(k));
  const playerInput = (): VolleyInput => {
    const stick = deviceInput.axis(), buttons = deviceInput.held();
    const forward = (anyHeld(KEYS.forward) ? 1 : 0) - (anyHeld(KEYS.back) ? 1 : 0) + stick.y, right = (anyHeld(KEYS.right) ? 1 : 0) - (anyHeld(KEYS.left) ? 1 : 0) + stick.x;
    const input = { forward: Math.max(-1, Math.min(1, forward)), right: Math.max(-1, Math.min(1, right)), jump: pressed.jump || anyHeld(KEYS.jump) || buttons.has('jump'), hit: anyHeld(KEYS.hit) || buttons.has('attack'), hitPressed: pressed.hit };
    pressed = { jump: false, hit: false };
    return input;
  };
  const cue = (event: VolleyEvent) => {
    if (event.type === 'hit' || event.type === 'spike' || event.type === 'jump' || event.type === 'land' || event.type === 'score' || event.type === 'whistle') onCue(event.type);
    else if (event.type === 'over') { again.ended(); if (event.side === 0) onCue('win'); } // The fanfare is for your win; a loss has had its point's chime.
  };
  const report = () => {
    if (!listener) return;
    const state: VolleyState = { score: [...match.score] as [number, number], target: match.target, phase: match.phase, winner: match.winner, server: match.server, scorer: match.lastScorer };
    const key = JSON.stringify(state);
    if (key !== lastReport) { lastReport = key; listener(state); }
  };

  /** Poses a player for what they are doing this frame. */
  const pose = (f: FolkFigure, p: VolleyPlayer, k: number, dt: number) => {
    const at = courtToWorld(p.a, p.l, COURT.ground - p.y);
    // Facing the net, or in a dive the way it goes.
    f.place(at.x, at.y, at.z, figureYaw(p));
    f.root.rotation.z = 0;
    const moving = Math.hypot(p.va, p.vl) > .5;
    if (p.state === 'dive') {
      // Flat out, arms reaching.
      f.root.rotation.z = -1.25; f.bend('L_Upperarm', 2.7); f.bend('R_Upperarm', 2.7); f.bend('L_Thigh', .2); f.bend('R_Thigh', .2); f.bend('L_Calf', .3); f.bend('R_Calf', .3); f.bend('Spine01', 0);
      f.root.position.y += .25;
    } else if (p.state === 'recover') {
      for (const s of ['L', 'R'] as const) { f.bend(`${s}_Thigh`, -1.3); f.bend(`${s}_Calf`, 2); f.bend(`${s}_Upperarm`, .6); f.bend(`${s}_Forearm`, .4); }
      f.bend('Spine01', .4); f.root.position.y -= .45;
    } else if (!p.onGround) {
      // In the air: the hitting arm high, swung through when it strikes.
      const swing = p.lastHit < 8 ? 1.2 : 0;
      f.bend('R_Upperarm', 2.9 - swing * 1.4); f.bend('R_Forearm', .2); f.bend('L_Upperarm', 1.9); f.bend('L_Forearm', .5);
      f.bend('L_Thigh', -.5); f.bend('R_Thigh', -.15); f.bend('L_Calf', .9); f.bend('R_Calf', .5); f.bend('Spine01', -.15 + swing * .3);
    } else if (p.lastHit < 14) {
      // A bump: arms out together, knees bent.
      for (const s of ['L', 'R'] as const) { f.bend(`${s}_Upperarm`, 1.25); f.bend(`${s}_Forearm`, 0); f.bend(`${s}_Thigh`, -.5); f.bend(`${s}_Calf`, .8); }
      f.bend('Spine01', .2); f.root.position.y -= .1;
    } else if (moving) {
      strides[k] += dt * 11;
      f.walk(strides[k], 1.4); f.bend('Spine01', .12);
    } else f.stand();
  };
  /** Stands the knight where your player is and tells its animation what that player is doing. */
  const poseHero = (node: TransformNode, p: VolleyPlayer) => {
    const at = courtToWorld(p.a, p.l, COURT.ground - p.y);
    node.position.set(at.x, at.y + CAPSULE_HALF, at.z);
    // Facing the net (north), the way the region turns the knight to face north; in a dive, turned
    // the way it goes and pitched forward along it.
    const r = heroRotation(p);
    node.rotation.set(r.x, r.y, r.z);
    if (p.state === 'dive') node.position.y += .2;
    const toMetres = 60 / PX_PER_METRE;
    // A dive is the flying kick; so is a strike in the air.
    const kicking = p.state === 'dive' || (!p.onGround && p.lastHit < 8);
    heroMotion = {
      planarSpeed: p.state === 'normal' ? Math.hypot(p.va, p.vl) * toMetres : 0, verticalSpeed: -p.vy * toMetres,
      airborne: !p.onGround || p.state === 'dive', homing: kicking, homingEntrySeconds: kicking ? .3 : null, bounced: false,
    };
  };
  const place = (dt: number) => {
    const heroPlays = !!hero && playing;
    hero?.setEnabled(heroPlays); figures[0].show(!heroPlays);
    match.players.forEach((p, k) => { if (k === 0 && heroPlays) poseHero(hero!, p); else pose(figures[k], p, k, dt); });
    const b = match.ball, at = playing ? courtToWorld(b.a, b.l, COURT.ground - b.y) : courtToWorld(COURT.net - 70, COURT.lateral + 40, COURT.ballRadius);
    ball.position.set(at.x, at.y, at.z); ball.rotation.x = b.spin;
    shadow.position.set(at.x, COURT_FLOOR + .015, at.z);
    const height = at.y - COURT_FLOOR; shadow.scaling.set(1 / (1 + height * .12), 1, 1 / (1 + height * .12));
  };
  place(0);

  let eye: Vector3 | null = null;
  const view: CameraView = {
    turn() { /* The camera keeps to the baseline. */ },
    zoom() { /* Fixed framing. */ },
    place(camera, dt) {
      const me = match.players[0], w = courtToWorld(Math.min(me.a, 300) - 330, me.l * .45, 330);
      const want = new Vector3(w.x, w.y, w.z);
      if (!eye) eye = want.clone(); else eye.addInPlace(want.subtract(eye).scale(1 - Math.exp(-4 * dt)));
      // The whole width of the court stays in view, on a phone held upright too.
      const aspect = scene.getEngine().getAspectRatio(camera);
      camera.fov = Math.min(1.9, Math.max(.9, 2 * Math.atan(Math.tan(.62) / aspect))); camera.minZ = .3;
      camera.position.copyFrom(eye);
      const look = courtToWorld(COURT.net + 60, me.l * .3, 70);
      camera.setTarget(new Vector3(look.x, look.y, look.z));
    },
  };

  /** Begins a match from the first serve, reporting the score as it changes. */
  function start(onState: (state: VolleyState) => void) {
    match = createBeachMatch(POINTS); ai = createBeachAi(1, AI_SKILL.normal); playing = true; carry = 0; eye = null; held.clear(); pressed = { jump: false, hit: false };
    deafUntil = performance.now() / 1000 + START_DEAF; // the press that starts a match may be a hit key
    listener = onState; lastReport = ''; padOwner.setEnabled(true); report();
  }

  return {
    casters, receivers, view, start,
    /** Hands your side to the knight: `node` carries a loaded knight, seated `CAPSULE_HALF` above its soles. */
    setHero(node: TransformNode) { hero = node; place(0); },
    /** What your player is doing, for the knight's animation. */
    heroMotion: (): KnightMotionSample => heroMotion,
    get playing() { return playing; },
    /** Holds the pad and touch buttons back, as while paused, without ending the match. */
    suspend(on: boolean) { padOwner.setEnabled(playing && !on); },
    stop() { playing = false; listener = null; padOwner.setEnabled(false); match = createBeachMatch(POINTS); place(0); },
    update(dt: number) {
      if (!playing) { // Waiting: the two stand by the net.
        place(dt); return;
      }
      carry += dt;
      for (let steps = 0; carry >= FRAME && steps < 6; steps++) {
        carry -= FRAME;
        stepMatch(match, [playerInput(), ai(match)]);
        for (const event of match.events) cue(event);
      }
      if (carry > FRAME) carry = 0;
      place(dt); report();
    },
  };
}
export type BeachVolleyball = ReturnType<typeof createBeachVolleyball>;
