import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import type { CameraView } from '../../babylon/followCamera';
import type { KnightMotionSample } from '../../babylon/knight';
import { CAPSULE_HALF } from '../../babylon/capsule';
import { createFolkFigure, type FolkFigure } from '../../city/folkFigure';
import { TOWNS } from '../../../domain/continent/continent';
import { SNOW, createSnowball, exposed, kidHeight, kidSpot, snowballHud, snowballResult, stepSnowball, windingUp, type SnowEvent, type SnowState } from '../../../domain/minigames/snowballFight';
import type { SoundCue } from '../../../domain/audio/soundCue';
import { STILL, createGameControls, dressWithProp, flat, type TownGame, type TownGameHost, type TownGameSession } from './townGame';

const FRAME = 1 / 60;
const SOUNDS: Partial<Record<SnowEvent, SoundCue>> = { throw: 'game.snow.throw', hit: 'game.snow.hit', miss: 'ui.back', windup: 'ui.move', 'kid-throw': 'game.snow.throw', ouch: 'game.snow.ouch', thud: 'game.snow.thud' };

/**
 * Where the yard lies: in the open ground south and a little east of the ice tower, clear of the road in from
 * the south (which runs a few metres west of the town's middle line) and of the inner ring of houses. The knight
 * stands at the south end facing north, so the children's walls have the tower behind them. Yard `x` (to the
 * knight's right) is east, which is -X; `d` is north.
 */
const town = TOWNS.find(t => t.id === 'ice-town')!;
export const SNOW_YARD = { x: town.x - 7, z: town.z - 22 } as const;
const toWorld = (x: number, d: number, h: number, floor: number) => new Vector3(SNOW_YARD.x - x, floor + h, SNOW_YARD.z + d);
/** Snowmen and pines round the yard, from the town's middle (east is -X): off the road and the houses' plots. */
const SNOWMEN = [[-15, -17], [-15, -11], [-9.5, -6.5]] as const, PINES = [[-15, -20], [-13.5, -7], [-16.5, -14]] as const;
const KID_SCALE = .75, PARTICLES = 7;

export function createSnowballFight(host: TownGameHost): TownGame {
  const { scene } = host, casters: AbstractMesh[] = [], receivers: AbstractMesh[] = [];
  const floor = host.ground(SNOW_YARD.x, SNOW_YARD.z);
  const snow = flat(scene, 'snowball-snow', '#f4f8ff', .28), shade = flat(scene, 'snowball-snow-shade', '#bcd2ee', .18);
  /** Where each wall's Tripo model goes once it loads, and the mounds it then replaces. */
  const wallProps: { x: number; d: number; half: number; height: number; yaw: number }[] = [], wallStandIns: Mesh[] = [];
  /** A snow wall: a white mound on a bluish skirt, with an invisible solid so the walking knight goes round it. */
  const mound = (name: string, x: number, d: number, half: number, height: number, yaw: number) => {
    const top = CreateSphere(name, { diameter: 1, segments: 12 }, scene);
    top.scaling.set(half * 2.15, height * 2, .95); top.position.copyFrom(toWorld(x, d, 0, floor)); top.material = snow;
    const skirt = CreateSphere(`${name}-skirt`, { diameter: 1, segments: 10 }, scene);
    skirt.scaling.set(half * 2.5, height * .7, 1.45); skirt.position.copyFrom(toWorld(x, d, 0, floor)); skirt.material = shade;
    const solid = CreateBox(`${name}-solid`, { width: half * 2, height, depth: .8 }, scene);
    solid.position.copyFrom(toWorld(x, d, height / 2, floor)); solid.isVisible = false;
    new PhysicsAggregate(solid, PhysicsShapeType.BOX, { mass: 0 }, scene);
    for (const m of [top, skirt, solid]) m.isPickable = false;
    casters.push(top); receivers.push(top, skirt);
    wallProps.push({ x, d, half, height, yaw }); wallStandIns.push(top, skirt);
  };
  // The children's walls face the knight, to the south; the knight's own faces them.
  mound('snowball-own-wall', 0, SNOW.ownWall.d, SNOW.ownWall.half, SNOW.ownWall.height, 0);
  SNOW.walls.forEach((w, i) => mound(`snowball-wall-${i}`, w.x, w.d, SNOW.wallHalf, SNOW.wallHeight, Math.PI));
  dressWithProp(host, 'snow-wall', wallStandIns, model => wallProps.map(w => {
    // A little over the solid's height and width, so the blocks cover it and a ducking knight is hidden.
    const tall = w.height * 1.12, p = toWorld(w.x, w.d, 0, floor);
    const wall = model.place(p.x, p.y, p.z, tall, w.yaw, w.half * 2.2 / (model.width * tall), .9 / (model.depth * tall));
    model.mesh.receiveShadows = true; return wall;
  }));
  // A trodden patch of snow under the yard, a little brighter than the paving.
  const patch = CreateDisc('snowball-yard', { radius: 1, tessellation: 40 }, scene);
  patch.rotation.x = Math.PI / 2; patch.scaling.set(9, 9.5, 1); patch.position.copyFrom(toWorld(0, 6.5, .02, floor)); patch.material = flat(scene, 'snowball-yard', '#e6eef8', .2); patch.isPickable = false; receivers.push(patch);
  // Snowmen with coal eyes and a carrot, and little pines.
  const coal = flat(scene, 'snowball-coal', '#222428'), carrot = flat(scene, 'snowball-carrot', '#f08a2a', .2), needles = flat(scene, 'snowball-pine', '#2f6b55', .06), bark = flat(scene, 'snowball-bark', '#6b4a32');
  const facing = (x: number, z: number) => Math.atan2(SNOW_YARD.x - x, SNOW_YARD.z - z);
  const snowmanStandIns: Mesh[] = [], pineStandIns: Mesh[] = [];
  for (const [dx, dz] of SNOWMEN) {
    const x = town.x + dx, z = town.z + dz, yaw = facing(x, z), fx = Math.sin(yaw), fz = Math.cos(yaw);
    const parts: Mesh[] = snowmanStandIns;
    for (const [r, y] of [[.55, .5], [.4, 1.25], [.28, 1.8]] as const) { const b = CreateSphere('snowman', { diameter: r * 2, segments: 10 }, scene); b.position.set(x, floor + y, z); b.material = snow; parts.push(b); }
    for (const side of [-1, 1]) { const e = CreateSphere('snowman-eye', { diameter: .07, segments: 4 }, scene); e.position.set(x + fx * .25 + fz * side * .1, floor + 1.88, z + fz * .25 - fx * side * .1); e.material = coal; parts.push(e); }
    const nose = CreateCylinder('snowman-nose', { height: .28, diameterTop: 0, diameterBottom: .07, tessellation: 6 }, scene);
    nose.position.set(x + fx * .38, floor + 1.8, z + fz * .38); nose.rotation.set(Math.PI / 2, yaw, 0); nose.material = carrot; parts.push(nose);
  }
  for (const p of snowmanStandIns) { p.isPickable = false; casters.push(p); }
  dressWithProp(host, 'snowman', snowmanStandIns, model => SNOWMEN.map(([dx, dz]) => {
    const x = town.x + dx, z = town.z + dz;
    return model.place(x, floor, z, 2.1, facing(x, z));
  }));
  for (const [dx, dz] of PINES) {
    const x = town.x + dx, z = town.z + dz;
    const trunk = CreateCylinder('snowball-pine-trunk', { height: .6, diameter: .25, tessellation: 6 }, scene); trunk.position.set(x, floor + .3, z); trunk.material = bark;
    const parts: Mesh[] = [trunk];
    for (const [r, y, h] of [[1.1, 1.2, 1.6], [.8, 2.1, 1.3], [.5, 2.85, 1]] as const) {
      const c = CreateCylinder('snowball-pine', { height: h, diameterTop: 0, diameterBottom: r * 2, tessellation: 8 }, scene); c.position.set(x, floor + y, z); c.material = needles; parts.push(c);
      const cap = CreateCylinder('snowball-pine-snow', { height: h * .3, diameterTop: 0, diameterBottom: r * .9, tessellation: 8 }, scene); cap.position.set(x, floor + y + h * .36, z); cap.material = snow; parts.push(cap);
    }
    for (const p of parts) { p.isPickable = false; casters.push(p); pineStandIns.push(p); }
  }
  dressWithProp(host, 'snow-pine', pineStandIns, model => PINES.map(([dx, dz], i) => model.place(town.x + dx, floor, town.z + dz, 3.4 + (i % 3) * .3, i * 2.1)));

  // The children, one at each wall, small townsfolk in the townsfolk's own clothes.
  const kids: FolkFigure[] = host.folkModels.length ? SNOW.walls.map((_, i) => createFolkFigure(scene, host.folkModels[i % host.folkModels.length], `snowball-kid-${i}`)) : [];
  for (const k of kids) casters.push(...k.meshes);
  // Snowballs, each with a shadow on the snow; a pool for each side.
  const shadowMaterial = flat(scene, 'snowball-shadow', '#000000', 0, .22);
  const makeBall = (name: string) => {
    const ball = CreateSphere(name, { diameter: .22, segments: 8 }, scene); ball.material = snow; ball.isPickable = false; casters.push(ball);
    const shadow = CreateDisc(`${name}-shadow`, { radius: .14, tessellation: 12 }, scene); shadow.rotation.x = Math.PI / 2; shadow.material = shadowMaterial; shadow.isPickable = false;
    ball.setEnabled(false); shadow.setEnabled(false);
    return { ball, shadow };
  };
  const yourBalls = Array.from({ length: 6 }, (_, i) => makeBall(`snowball-yours-${i}`)), theirBalls = Array.from({ length: 6 }, (_, i) => makeBall(`snowball-theirs-${i}`));
  // Bursts of snow where a ball breaks: a few crumbs thrown out and falling.
  const bursts = Array.from({ length: 8 }, (_, i) => ({
    age: 1, crumbs: Array.from({ length: PARTICLES }, (_, j) => {
      const mesh = CreateSphere(`snowball-crumb-${i}-${j}`, { diameter: .12, segments: 4 }, scene); mesh.material = snow; mesh.isPickable = false; mesh.setEnabled(false);
      return { mesh, v: new Vector3() };
    }),
  }));
  let nextBurst = 0;
  const burst = (at: Vector3, size: number) => {
    const b = bursts[nextBurst]; nextBurst = (nextBurst + 1) % bursts.length; b.age = 0;
    b.crumbs.forEach((c, j) => {
      const a = j / PARTICLES * Math.PI * 2 + Math.random() * .5;
      c.v.set(Math.cos(a) * 1.6 * size, (1.4 + Math.random() * 1.6) * size, Math.sin(a) * 1.6 * size); c.mesh.position.copyFrom(at); c.mesh.setEnabled(true);
    });
  };
  // The aim: a ring at chest height over the walls, warm when a child is under it.
  const reticle = CreateTorus('snowball-reticle', { diameter: .6, thickness: .06, tessellation: 24 }, scene);
  reticle.rotation.x = Math.PI / 2; reticle.isPickable = false;
  const cool = flat(scene, 'snowball-reticle-cool', '#7fd0ff', .9), warm = flat(scene, 'snowball-reticle-warm', '#ff8a3a', .9);
  const dot = CreateSphere('snowball-reticle-dot', { diameter: .08, segments: 4 }, scene); dot.parent = reticle; dot.isPickable = false; dot.material = cool;
  reticle.material = cool;

  const controls = createGameControls(['丟雪球', '蹲下']);
  scene.onDisposeObservable.add(() => controls.dispose());
  let pendingThrow = false, game: SnowState = createSnowball(1), session: TownGameSession | null = null, playing = false, carry = 0, finished = false, lastHud = '', ouch = 0;
  let knight: TransformNode | null = null, motion: KnightMotionSample = STILL;
  const showPlay = (on: boolean) => {
    reticle.setEnabled(on); knight?.setEnabled(on);
    if (!on) { for (const k of kids) k.show(false); for (const p of [...yourBalls, ...theirBalls]) { p.ball.setEnabled(false); p.shadow.setEnabled(false); } }
  };
  showPlay(false);

  const poseKids = () => {
    const at = toWorld(game.knight.x, 0, 0, floor);
    kids.forEach((f, i) => {
      const kid = game.kids.find(k => k.wall === i), up = kid ? kidHeight(kid) : 0;
      if (!kid || (up <= .01 && kid.hit === null)) { f.show(false); return; }
      const spot = kidSpot(kid), p = toWorld(spot.x, spot.d, 0, floor);
      f.show(true); f.place(p.x, p.y, p.z, Math.atan2(at.x - p.x, at.z - p.z), KID_SCALE); f.root.rotation.z = 0;
      if (kid.hit !== null) {
        // Knocked back, arms flung up, then down out of sight.
        const fall = Math.min(1, kid.hit / .25);
        f.root.rotation.z = fall * .9; f.root.position.y = p.y - Math.max(0, kid.hit - .3) * 2;
        f.bend('L_Upperarm', 2.4); f.bend('R_Upperarm', 2.4); f.bend('L_Forearm', .3); f.bend('R_Forearm', .3); f.bend('Spine01', -.3);
        for (const s of ['L', 'R'] as const) { f.bend(`${s}_Thigh`, -.3); f.bend(`${s}_Calf`, .5); }
        return;
      }
      f.root.position.y = p.y - (1 - up) * .75;
      const release = kid.windAt === null ? Infinity : kid.windAt + SNOW.windUp;
      if (windingUp(kid)) {
        // Arm back and high, the other pointing at the knight.
        const lift = Math.min(1, (kid.age - kid.windAt!) / .25);
        f.bend('R_Upperarm', 2.8 * lift); f.bend('R_Forearm', .9 * lift); f.bend('L_Upperarm', -1.2 * lift); f.bend('L_Forearm', .2); f.bend('Spine01', -.2 * lift);
        f.bend('L_Thigh', -.35); f.bend('R_Thigh', .1); f.bend('L_Calf', .3); f.bend('R_Calf', .2);
      } else if (kid.thrown && kid.age < release + SNOW.afterThrow) {
        const t = (kid.age - release) / SNOW.afterThrow;
        f.bend('R_Upperarm', 2.8 - Math.min(1, t * 2) * 3.6); f.bend('R_Forearm', .3); f.bend('L_Upperarm', -.4); f.bend('Spine01', .3);
        f.bend('L_Thigh', -.35); f.bend('R_Thigh', .1); f.bend('L_Calf', .3); f.bend('R_Calf', .2);
      } else f.stand();
    });
  };
  const poseBalls = (pool: typeof yourBalls, balls: SnowState['yours']) => pool.forEach((p, i) => {
    const b = balls[i], on = !!b;
    p.ball.setEnabled(on); p.shadow.setEnabled(on);
    if (!b) return;
    p.ball.position.copyFrom(toWorld(b.x, b.d, b.h, floor));
    p.shadow.position.set(p.ball.position.x, floor + .04, p.ball.position.z);
    const s = 1 / (1 + b.h * .3); p.shadow.scaling.set(s, s, s);
  });
  const place = (dt: number) => {
    const k = game.knight, at = toWorld(k.x, 0, 0, floor);
    ouch = Math.max(0, ouch - dt);
    if (knight) {
      // Ducking drops the double behind its wall; a hit rocks it back.
      knight.position.set(at.x, at.y + CAPSULE_HALF - (k.ducking ? .75 : 0), at.z);
      knight.rotation.set(ouch * .5, Math.PI, 0);
    }
    motion = { ...STILL, planarSpeed: Math.abs(k.vx) * .6, swordSeconds: k.throwing, airborne: k.ducking, verticalSpeed: k.ducking ? -3 : 0 };
    poseKids();
    poseBalls(yourBalls, game.yours); poseBalls(theirBalls, game.theirs);
    reticle.position.copyFrom(toWorld(game.aim.x, game.aim.d, SNOW.chest + .05, floor));
    const onKid = game.kids.some(c => exposed(c) && Math.hypot(kidSpot(c).x - game.aim.x, kidSpot(c).d - game.aim.d) <= SNOW.hitRadius);
    reticle.material = dot.material = onKid ? warm : cool;
    for (const b of bursts) {
      if (b.age >= .5) continue;
      b.age += dt;
      const gone = b.age >= .5, scale = 1 - b.age * 1.6;
      for (const c of b.crumbs) {
        if (gone) { c.mesh.setEnabled(false); continue; }
        c.v.y -= SNOW.gravity * dt; c.mesh.position.addInPlace(c.v.scale(dt)); c.mesh.position.y = Math.max(floor + .05, c.mesh.position.y); c.mesh.scaling.setAll(Math.max(.2, scale));
      }
    }
  };

  let eye: Vector3 | null = null;
  const view: CameraView = {
    turn() { /* fixed: over the knight's shoulder */ },
    zoom() { /* fixed framing */ },
    place(camera, dt) {
      // Over its left shoulder: the right would sit in the corner house.
      const k = game.knight, want = toWorld(k.x * .6 - .5, -4.4, 3.2 - (k.ducking ? .4 : 0), floor);
      if (!eye) eye = want.clone(); else eye.addInPlace(want.subtract(eye).scale(1 - Math.exp(-5 * dt)));
      const aspect = scene.getEngine().getAspectRatio(camera);
      camera.fov = Math.min(1.6, Math.max(.8, 2 * Math.atan(Math.tan(.5) / aspect))); camera.minZ = .2;
      camera.position.copyFrom(eye); camera.setTarget(toWorld(game.aim.x * .3, 9.5, .7, floor));
    },
  };
  const report = () => {
    if (!session) return;
    const hud = snowballHud(game), key = JSON.stringify(hud);
    if (key !== lastHud) { lastHud = key; session.hud(hud); }
    const result = snowballResult(game);
    if (result && !finished) { finished = true; session.finish(result); if (result.grade !== 'C') host.playCue('stage.goal'); }
  };

  return {
    id: 'snowball-fight', casters, receivers, view,
    centre: { x: SNOW_YARD.x, y: floor, z: SNOW_YARD.z + 7 },
    get playing() { return playing; },
    start(next) {
      session = next; game = createSnowball(Date.now()); playing = true; pendingThrow = false; finished = false; carry = 0; eye = null; lastHud = ''; ouch = 0;
      controls.setEnabled(true); showPlay(true);
      if (!knight) void host.knight('snowball-knight', () => motion).then(node => { knight = node; node.setEnabled(playing); place(0); });
      place(0); report();
    },
    stop() { playing = false; session = null; controls.setEnabled(false); showPlay(false); },
    suspend(on) { controls.setEnabled(playing && !on); },
    update(dt) {
      if (!playing) return;
      carry += dt;
      // A press waits for the next step, which a fast frame may not reach.
      const move = controls.move(), duck = controls.held('alt'); pendingThrow ||= controls.pressed('act');
      for (let steps = 0; carry >= FRAME && steps < 6; steps++) {
        carry -= FRAME;
        stepSnowball(game, { x: move.x, y: move.y, throw: pendingThrow, duck }, FRAME); pendingThrow = false;
        for (const event of game.events) { const cue = SOUNDS[event]; if (cue) host.playCue(cue); }
        for (const i of game.impacts) {
          burst(toWorld(i.x, i.d, Math.max(.1, i.h), floor), i.on === 'snow' ? .7 : 1.1);
          if (i.on === 'knight') ouch = .6;
        }
      }
      if (carry > FRAME) carry = 0;
      place(dt); report();
    },
  };
}
