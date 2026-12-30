import { gateFoot, obstacleOffset, type Rail, type SpeedStage } from './speedStage';
import { doorOpen, startState, type RoomState } from '../puzzle/pushRoom';
import { ROOM_CELL, enterRoom, roomToRoute, stepWalk, type RoomWay, type Walker } from '../puzzle/roomWalk';

/** Starting values follow SilverKnight, the reference the user chose. Metres and seconds. */
export const SPEED = {
  gravity: 38, slopeGravity: 22, jump: 14.8,
  run: 34, boost: 66, boostAccel: 58, boostKick: 14, boostSeconds: 3.6, boostDrop: 80,
  brake: 78, airBrake: 110, coast: 26, turn: 1.5, walkOut: 8.5,
  side: 12, boostSide: 14, sidePull: 120, edge: .7,
  slideKick: 3.5, slideDrag: 5, stomp: 78,
  homing: 62, homingRange: 25, airDash: 46, bounceUp: 13, bounceForward: 26,
  railCruise: 44, railMin: 28, railCatch: 2.2, hopSeconds: .19, hopHeight: .75, railOff: 11,
  pad: 56, padSeconds: 1.2, hurt: 16, invulnerable: 1.4,
  height: 1.75, slideHeight: .8, radius: .42, coinEnergy: .045,
} as const;
const COYOTE = .1, BUFFER = .13, FALL = 25, STEP = 1 / 120;
/**
 * Off the road: ground up to `STEP_UP` higher is stepped onto and anything higher up to `HEAD` is a wall. Ground from
 * which neither end of the road round it can be jumped back to (`CLIMB` up) is a pit, and ends the try after `TRAPPED`.
 */
const STEP_UP = .5, HEAD = 2.6, CLIMB = 2.6, TRAPPED = .6;

export interface SpeedInput { readonly x: number; readonly y: number; readonly jump: boolean; readonly attack: boolean; readonly slide: boolean; readonly boost: boolean }
export const NO_INPUT: SpeedInput = { x: 0, y: 0, jump: false, attack: false, slide: false, boost: false };
export type SpeedEvent = 'jump' | 'land' | 'boost' | 'slide' | 'stomp' | 'homing' | 'hit' | 'spring' | 'pad' | 'rail' | 'hop' | 'coin' | 'hurt' | 'fall' | 'checkpoint' | 'finish' | 'room' | 'push' | 'reset' | 'turn';

/** Mutable on purpose: it steps 120 times a second. `y` is the world height of the feet. */
export interface SpeedRun {
  readonly stage: SpeedStage;
  s: number; d: number; y: number; v: number; side: number; up: number;
  /** The way along the route the knight faces: 1 on, -1 back. Speeds that belong to the knight (a run, a boost, a dash) go this way. */
  dir: 1 | -1;
  /** Turned round by holding back: back stays the way the knight now runs until the stick lets go of it. */
  turned: boolean;
  mode: 'ground' | 'air' | 'rail' | 'homing';
  sliding: boolean; stomping: boolean; boosting: boolean; shedding: boolean; energy: number;
  rail: Rail | null; hop: { from: number; t: number } | null; railCool: number;
  target: number | null; dashed: boolean;
  padTime: number; invulnerable: number; coyote: number; buffer: number; slideTime: number; homingTime: number;
  readonly downTargets: Set<number>; readonly takenCoins: Set<number>;
  hits: number; falls: number; checkpoint: number; time: number; finished: boolean;
  /** In the air off a guided spring, which carries the knight at its own speed. */
  guided: boolean;
  /** Seconds spent on ground off the road with no way back up to it. */
  stuck: number;
  /** Seconds since the stage opened, running before the first move too: what drop gates keep time by. */
  clock: number;
  held: SpeedInput;
  /** The room (in `stage.doors`) the knight is walking in, and where in it, or null on the road. */
  room: number | null;
  walker: Walker | null;
  /** Each room's blocks, kept as they were left. */
  readonly roomStates: RoomState[];
  /** Rooms walked out of by their exit. */
  readonly rooms: Set<number>;
  /** The lava behind the knight: which of the stage's surges it is, and how far along the route it has come. */
  lava: { readonly surge: number; front: number } | null;
}
export function createSpeedRun(stage: SpeedStage): SpeedRun {
  const { s } = stage.checkpoints[0];
  return {
    stage, s, d: 0, y: stage.at(s).y, v: 0, side: 0, up: 0, dir: 1, turned: false, mode: 'ground',
    sliding: false, stomping: false, boosting: false, shedding: false, energy: 1, rail: null, hop: null, railCool: 0, target: null, dashed: false,
    padTime: 0, invulnerable: 0, coyote: 0, buffer: 0, slideTime: 0, homingTime: 0,
    downTargets: new Set(), takenCoins: new Set(), hits: 0, falls: 0, checkpoint: 0, time: 0, clock: 0, finished: false, guided: false, held: NO_INPUT, stuck: 0, room: null, walker: null, roomStates: stage.doors.map(d => startState(d.room)), rooms: new Set(), lava: null,
  };
}
const toward = (a: number, b: number, by: number) => Math.abs(b - a) <= by ? b : a + Math.sign(b - a) * by;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/**
 * What a homing dash can take: the stage's targets, then its springs and its pads (numbered on after the targets),
 * which it lands the knight on so they throw it on. `y` is the world height the knight's middle goes to.
 */
export function homingPoint({ stage }: SpeedRun, i: number): { s: number; d: number; y: number; launcher: boolean } {
  const t = stage.targets[i];
  if (t) return { s: t.s, d: t.d, y: stage.at(t.s).y + t.y, launcher: false };
  const k = i - stage.targets.length, l = k < stage.springs.length ? stage.springs[k] : stage.pads[k - stage.springs.length];
  return { s: l.s, d: 0, y: stage.at(l.s).y + 1, launcher: true };
}
const homingCount = ({ stage }: SpeedRun) => stage.targets.length + stage.springs.length + stage.pads.length;
/** The boost, or the moment after a pad: what breaks guards on foot. */
export const charging = (run: SpeedRun): boolean => run.boosting || run.padTime > 0;

/** The speed the way the knight faces, and setting it. */
const ahead = (run: SpeedRun) => run.v * run.dir;
const setAhead = (run: SpeedRun, u: number) => { run.v = u * run.dir; };
/** The nearest thing in front of the knight, the way it faces, that a homing dash would take, or null. */
export function homingTarget(run: SpeedRun): number | null {
  if (run.mode !== 'air' || run.stomping) return null;
  let best: number | null = null, range: number = SPEED.homingRange;
  for (let i = 0; i < homingCount(run); i++) {
    const t = homingPoint(run, i), front = (t.s - run.s) * run.dir;
    if (run.downTargets.has(i) || front < .5 || front > SPEED.homingRange || Math.abs(t.d - run.d) > 8) continue;
    // A spring or a pad is taken only from above: not one the knight would have to dash up to.
    if (t.launcher && t.y - 1 > run.y) continue;
    const distance = Math.hypot(front, t.d - run.d, t.y - run.y - 1);
    if (distance < range) { best = i; range = distance; }
  }
  return best;
}

/** Puts the run at a checkpoint. Everything past it is back in place, so a missed crystal crossing can be tried again. */
export function restartAt(run: SpeedRun, checkpoint: number): void {
  const { s } = run.stage.checkpoints[checkpoint];
  Object.assign(run, {
    checkpoint, s, d: 0, y: run.stage.at(s).y, v: 0, side: 0, up: 0, dir: 1, turned: false, mode: 'ground', sliding: false, stomping: false, boosting: false, shedding: false,
    rail: null, hop: null, railCool: 0, target: null, dashed: false, guided: false, padTime: 0, buffer: 0, coyote: 0, invulnerable: 1.2, energy: Math.max(run.energy, .6), stuck: 0,
  } satisfies Partial<SpeedRun>);
  for (const i of run.downTargets) if (run.stage.targets[i].s > s) run.downTargets.delete(i);
  for (const i of run.takenCoins) if (run.stage.coins[i].s > s) run.takenCoins.delete(i);
  run.stage.doors.forEach((door, i) => { if (door.s > s) { run.rooms.delete(i); run.roomStates[i] = startState(door.room); } });
  run.room = null; run.walker = null; run.lava = null;
}

/** Walks the knight into a room by its entrance or its exit. */
function walkIn(run: SpeedRun, i: number, by: RoomWay, events: SpeedEvent[]): void {
  const door = run.stage.doors[i];
  Object.assign(run, {
    room: i, walker: enterRoom(door.room, by, Math.abs(run.v) / ROOM_CELL), y: run.stage.at(door.s).y, v: 0, up: 0, side: 0, mode: 'ground', turned: false,
    sliding: false, stomping: false, shedding: false, padTime: 0, target: null, rail: null, hop: null,
  } satisfies Partial<SpeedRun>);
  placeInRoom(run);
  events.push('room');
}
function placeInRoom(run: SpeedRun): void {
  const door = run.stage.doors[run.room!], { along, across } = roomToRoute(door.room, run.walker!.x, run.walker!.z);
  run.s = door.s + along; run.d = across;
}
/** Out of a room onto the road: on past the exit, or back the way the knight came in by the entrance. */
function walkOut(run: SpeedRun, way: RoomWay): void {
  const i = run.room!, door = run.stage.doors[i], dir = way === 'exit' ? 1 : -1, s = way === 'exit' ? door.s + door.length + .6 : door.s - .6;
  if (way === 'exit') run.rooms.add(i);
  // Out at the speed it ran in the room, and on from there.
  const speed = Math.max(SPEED.walkOut, (run.walker?.speed ?? 0) * ROOM_CELL);
  Object.assign(run, { room: null, walker: null, s, d: 0, y: run.stage.at(s).y, dir, v: dir * speed, mode: 'ground' } satisfies Partial<SpeedRun>);
}
/** Out by the exit at once, the room's time counted: for the tests and the preview's autopilot. */
export function skipRoom(run: SpeedRun, seconds: number): void {
  if (run.room === null) return;
  walkOut(run, 'exit'); run.time += seconds;
}

/** Advances a frame in equal steps of at most 1/120 s, so movement stays smooth at any refresh rate. */
export function stepSpeedRun(run: SpeedRun, input: SpeedInput, dt: number): SpeedEvent[] {
  const events: SpeedEvent[] = [], count = Math.max(1, Math.ceil(dt / STEP - 1e-6));
  for (let i = 0; i < count; i++) step(run, input, dt / count, events);
  return events;
}

/**
 * The stick, read the way the knight faces: `y` is then on (positive) or back. Behind the knight the camera turns with
 * it, so up is on; side-on the route runs across the screen with the way on to the right, so right (and up) is on along the
 * route whichever way the knight faces, whichever of the two is pushed further.
 */
function facingInput(run: SpeedRun, input: SpeedInput): SpeedInput {
  if (run.stage.side(run.s)) return { ...input, x: 0, y: (Math.abs(input.x) > Math.abs(input.y) ? input.x : input.y) * run.dir };
  // Held back through a turn, back stays on until the stick lets go of it.
  if (run.turned) { if (input.y < -.3) return { ...input, y: -input.y }; run.turned = false; }
  return input;
}

function step(run: SpeedRun, raw: SpeedInput, dt: number, events: SpeedEvent[]): void {
  const before = run.held, pressed = { jump: raw.jump && !before.jump, attack: raw.attack && !before.attack, slide: raw.slide && !before.slide };
  run.held = raw; run.clock += dt;
  // The clock starts with the first move.
  if (!run.finished && (run.time > 0 || run.v !== 0 || run.mode !== 'ground')) run.time += dt;
  if (run.room !== null) { walkRoom(run, raw, pressed.attack, dt, events); return; }
  const input = run.finished ? { ...NO_INPUT, y: -1 } : facingInput(run, raw);
  for (const timer of ['padTime', 'invulnerable', 'coyote', 'buffer', 'railCool'] as const) run[timer] = Math.max(0, run[timer] - dt);
  if (pressed.jump) run.buffer = BUFFER;
  if (run.mode !== 'air' || run.stomping || input.y < -.3) run.guided = false;

  boost(run, input, dt, events);
  if (run.mode === 'rail') rideRail(run, input, before, dt, events);
  else if (run.mode === 'homing') home(run, dt, events);
  else {
    if (run.buffer > 0 && (run.mode === 'ground' || run.coyote > 0)) jump(run, events);
    else if (run.mode === 'air' && !run.stomping) {
      if (pressed.slide) { run.stomping = true; run.up = -SPEED.stomp; events.push('stomp'); }
      else if (pressed.jump || pressed.attack) dash(run, events);
    }
    if (run.mode === 'ground') runOnRoad(run, input, dt, events);
    else if (run.mode === 'air') fly(run, input, dt, events);
  }
  touch(run, events);
  if (flood(run, dt)) { run.falls++; events.push('fall'); restartAt(run, run.checkpoint); return; }
  run.stuck = trapped(run) ? run.stuck + dt : 0;
  if (run.y < run.stage.at(run.s).y - FALL || run.stuck > TRAPPED) { run.falls++; events.push('fall'); restartAt(run, run.checkpoint); }
}

/** Brings the lava on behind the knight; true once it reaches it. */
function flood(run: SpeedRun, dt: number): boolean {
  const i = run.stage.surges.findIndex(p => run.s >= p.from && run.s < p.to);
  if (i >= 0 && run.lava?.surge !== i) run.lava = { surge: i, front: run.s - run.stage.surges[i].lead };
  if (!run.lava) return false;
  const { to, speed, lead } = run.stage.surges[run.lava.surge];
  run.lava.front = Math.min(to, Math.max(run.lava.front + speed * dt, run.s - lead));
  return !run.finished && run.s < run.lava.front;
}

/** In a room the knight walks wherever the stick points; out of its entrance or exit it is back on the road. */
function walkRoom(run: SpeedRun, input: SpeedInput, strike: boolean, dt: number, events: SpeedEvent[]): void {
  // The boost works in a room as on the road, on the same energy: a boost held into a room keeps going.
  const was = run.boosting;
  run.boosting = input.boost && run.energy > 0 && (was || run.energy > .08);
  if (run.boosting) {
    run.energy = Math.max(0, run.energy - dt / SPEED.boostSeconds);
    if (!was) events.push('boost');
  } else if (!input.boost) run.energy = Math.min(1, run.energy + dt * .06);
  const i = run.room!, door = run.stage.doors[i], step = stepWalk(door.room, run.roomStates[i], run.walker!, { ...input, boost: run.boosting }, strike, dt);
  run.roomStates[i] = step.state;
  if (step.pushed) events.push('push');
  if (step.reset) events.push('reset');
  if (step.out) walkOut(run, step.out);
  else placeInRoom(run);
}

function turnRound(run: SpeedRun, events: SpeedEvent[]): void {
  run.dir = run.dir === 1 ? -1 : 1;
  run.turned = !run.stage.side(run.s);
  events.push('turn');
}

function boost(run: SpeedRun, input: SpeedInput, dt: number, events: SpeedEvent[]): void {
  const was = run.boosting;
  run.boosting = input.boost && !run.guided && !run.sliding && !run.stomping && run.mode !== 'homing' && run.energy > 0 && (was || run.energy > .08);
  if (run.boosting) {
    run.energy = Math.max(0, run.energy - dt / SPEED.boostSeconds); run.shedding = false;
    if (!was) {
      const u = ahead(run);
      setAhead(run, Math.max(u, Math.min(Math.max(u, 30) + SPEED.boostKick, SPEED.boost)));
      if (run.mode === 'air') run.up = Math.max(run.up, 0);
      events.push('boost');
    }
    setAhead(run, Math.max(ahead(run), Math.min(SPEED.boost, ahead(run) + SPEED.boostAccel * dt)));
  } else {
    if (was) run.shedding = true;
    if (!input.boost) run.energy = Math.min(1, run.energy + dt * .06);
  }
  // Letting go drops back to a run at once. A slide or a pad keeps the speed.
  if (run.shedding && !run.guided && !run.sliding && run.padTime <= 0) {
    const floor = run.mode === 'rail' ? SPEED.railCruise : SPEED.run;
    if (ahead(run) > floor) setAhead(run, Math.max(floor, ahead(run) - SPEED.boostDrop * dt));
    else run.shedding = false;
  }
}

/** Sideways is for changing lanes, and the kerb holds: only a gap ahead can be fallen into. */
function steer(run: SpeedRun, input: SpeedInput, dt: number): void {
  // Side-on, the stick only runs and the knight is drawn back onto the line it is seen along.
  if (run.stage.side(run.s)) { run.side = 0; run.d = toward(run.d, 0, 20 * dt); return; }
  const most = run.boosting ? SPEED.boostSide : 5 + (SPEED.side - 5) * clamp(Math.abs(run.v) / 20, 0, 1), half = run.stage.laneHalf(run.s) - SPEED.edge;
  // The stick's right is the knight's right, which is the route's left once it faces back.
  run.side = toward(run.side, input.x * run.dir * most * (run.sliding ? .5 : 1), SPEED.sidePull * dt);
  run.d += run.side * dt;
  if (Math.abs(run.d) > half) { run.d = toward(run.d, Math.sign(run.d) * half, 20 * dt); if (run.side * run.d > 0) run.side = 0; }
}

function runOnRoad(run: SpeedRun, input: SpeedInput, dt: number, events: SpeedEvent[]): void {
  if (input.slide && !run.sliding && ahead(run) > 6) { run.sliding = true; run.slideTime = 0; if (ahead(run) < 30) setAhead(run, ahead(run) + SPEED.slideKick); events.push('slide'); }
  if (run.sliding) {
    run.slideTime += dt; setAhead(run, ahead(run) - SPEED.slideDrag * dt);
    const under = run.stage.obstacles.some(o => o.kind === 'high' && Math.abs(o.s - run.s) < 1.5)
      || run.stage.gates.some(g => g.kind === 'drop' && Math.abs(g.s - run.s) < 1.5 && gateFoot(g, run.clock, run.downTargets) < SPEED.height);
    if ((!input.slide && run.slideTime > .3 && !under) || ahead(run) < 3.5) run.sliding = false;
  } else if (!run.boosting) {
    const u = ahead(run);
    if (input.y > .15) {
      if (u < 0) setAhead(run, toward(u, 0, SPEED.brake * dt));
      else if (u < SPEED.run) setAhead(run, Math.min(SPEED.run, u + (u < 12 ? 32 : u < 24 ? 17 : 8) * input.y * dt));
      else setAhead(run, u - 4.5 * dt);
    } else if (input.y < -.3) {
      // Back brakes, and once the knight has all but stopped it turns round to run the other way.
      setAhead(run, toward(u, 0, SPEED.brake * dt));
      if (!run.finished && Math.abs(run.v) < SPEED.turn) turnRound(run, events);
    } else run.v = toward(run.v, 0, SPEED.coast * dt);
  }
  if (Math.abs(run.v) > 6) run.v -= run.stage.at(run.s).slope * SPEED.slopeGravity * dt;
  steer(run, input, dt);
  walk(run, dt);
}

/** What is underfoot at `s`: a height, a wall too high to step onto, or nothing. */
function footing(run: SpeedRun, s: number): number | 'wall' | null {
  const { stage } = run;
  let y: number | null;
  if (stage.roadAt(s)) y = stage.at(s).y;
  else { const p = stage.position(s, run.d, 0); y = stage.floor(p.x, p.z, run.y + HEAD); }
  return y !== null && y > run.y + STEP_UP ? 'wall' : y;
}

/** On foot, along the road or, off it, over whatever ground the place has there; a drop is fallen from. */
function walk(run: SpeedRun, dt: number): void {
  const { stage } = run, from = run.s, to = Math.max(1, run.s + run.v * dt);
  if (stage.roadAt(from) && stage.roadAt(to)) { run.s = to; run.y = stage.at(to).y; return; }
  const y = footing(run, to);
  if (y === 'wall') { run.v = 0; return; }
  run.s = to;
  if (y !== null && y >= run.y - STEP_UP) run.y = y;
  else { run.mode = 'air'; run.sliding = run.dashed = false; run.up = 0; run.coyote = COYOTE; }
}

/** On ground off the road, lower than a jump reaches up to the road on either side of it. */
function trapped(run: SpeedRun): boolean {
  const { stage } = run;
  if (run.mode !== 'ground' || stage.roadAt(run.s)) return false;
  const before = stage.roads.filter(r => r.to < run.s).at(-1), after = stage.roads.find(r => r.from > run.s);
  return [before?.to, after?.from].every(s => s === undefined || stage.at(s).y - run.y > CLIMB);
}

function jump(run: SpeedRun, events: SpeedEvent[]): void {
  Object.assign(run, { mode: 'air', sliding: false, dashed: false, up: SPEED.jump, coyote: 0, buffer: 0, rail: null, hop: null, railCool: .2 } satisfies Partial<SpeedRun>);
  events.push('jump');
}
function dash(run: SpeedRun, events: SpeedEvent[]): void {
  const target = homingTarget(run);
  if (target !== null) Object.assign(run, { mode: 'homing', target, homingTime: 0, buffer: 0 } satisfies Partial<SpeedRun>);
  else if (run.guided) return;
  else if (!run.dashed) Object.assign(run, { dashed: true, buffer: 0, v: run.dir * Math.max(ahead(run), SPEED.airDash), up: Math.max(run.up, 2) } satisfies Partial<SpeedRun>);
  else return;
  events.push('homing');
}

function fly(run: SpeedRun, input: SpeedInput, dt: number, events: SpeedEvent[]): void {
  const { stage } = run;
  if (!run.stomping) run.up -= SPEED.gravity * dt;
  const u = ahead(run);
  if (input.y < -.3) {
    setAhead(run, toward(u, 0, SPEED.airBrake * dt));
    // The knight turns round in the air as on foot, and the camera with it.
    if (!run.finished && Math.abs(run.v) < SPEED.turn) turnRound(run, events);
  } else if (!run.guided && input.y > .15 && u < SPEED.run) setAhead(run, Math.min(SPEED.run, u + (u < 0 ? 40 : 10) * dt));
  steer(run, input, dt);
  const was = run.y - stage.at(run.s).y, from = run.s, high = run.y;
  run.s = Math.max(1, run.s + run.v * dt); run.y += run.up * dt;
  const ground = stage.at(run.s).y, road = stage.roadAt(run.s);
  const land = (y: number) => { Object.assign(run, { mode: 'ground', y, up: 0, stomping: false, dashed: false, coyote: 0 } satisfies Partial<SpeedRun>); events.push('land'); };
  if (road) {
    if (run.y > ground) return;
    // Just below the surface still lands on it; lower than that is the end face of the road.
    if (was >= -.9) land(ground);
    else if (!stage.roadAt(from)) { run.s = from; run.v = 0; }
    return;
  }
  const rail = run.railCool > 0 || run.y > ground ? undefined : stage.rails.filter(r => run.s >= r.from && run.s <= r.to && Math.abs(r.d - run.d) <= SPEED.railCatch)
    .sort((a, b) => Math.abs(a.d - run.d) - Math.abs(b.d - run.d))[0];
  if (rail && was >= -1.2) {
    // A rail is ridden the way the knight faces, back as well as on.
    Object.assign(run, { mode: 'rail', rail, hop: { from: run.d, t: 0 }, y: ground, up: 0, side: 0, stomping: false, dashed: false, v: run.dir * Math.max(run.v * run.dir, SPEED.railMin) } satisfies Partial<SpeedRun>);
    events.push('rail');
    return;
  }
  // Over a gap, the place's own ground is solid: its walls stop the knight and its floors catch it.
  const p = stage.position(run.s, run.d, 0), top = stage.floor(p.x, p.z, run.y + HEAD);
  if (top !== null && top > Math.max(high, run.y) + STEP_UP) { run.s = from; run.v = 0; return; }
  if (top !== null && run.y <= top) { land(top); return; }
  // So is another part of the route under this one, as on the turn below on a climb round a tower.
  const below = run.up < 0 ? stage.roadBelow(run.s, run.d, high + .05, run.y) : null;
  if (below) { run.s = below.s; run.d = below.d; land(stage.at(below.s).y); }
}

function home(run: SpeedRun, dt: number, events: SpeedEvent[]): void {
  const i = run.target!, t = homingPoint(run, i), ds = t.s - run.s, dd = t.d - run.d, dy = t.y - 1 - run.y, distance = Math.hypot(ds, dd, dy), move = Math.max(SPEED.homing, Math.abs(run.v)) * dt;
  run.homingTime += dt;
  // Onto a spring or a pad: the knight lands on it, and it throws the knight on as if run onto.
  if (distance <= move + .6 && t.launcher) {
    Object.assign(run, { mode: 'ground', target: null, s: t.s, d: t.d, y: run.stage.at(t.s).y, up: 0, v: run.dir * Math.max(Math.abs(run.v), SPEED.run), padTime: 0, dashed: false, coyote: 0 } satisfies Partial<SpeedRun>);
    events.push('land');
    return;
  }
  if (distance <= move + .6) { run.downTargets.add(i); bounce(run, events); return; }
  run.s += ds / distance * move; run.d += dd / distance * move; run.y += dy / distance * move;
}
function bounce(run: SpeedRun, events: SpeedEvent[]): void {
  Object.assign(run, { mode: 'air', target: null, up: SPEED.bounceUp, v: SPEED.bounceForward * run.dir, side: 0, dashed: false, shedding: false, coyote: 0 } satisfies Partial<SpeedRun>);
  events.push('hit');
}

function rideRail(run: SpeedRun, input: SpeedInput, before: SpeedInput, dt: number, events: SpeedEvent[]): void {
  if (run.buffer > 0) { jump(run, events); return; }
  if (!run.boosting) {
    const u = ahead(run);
    setAhead(run, toward(u, SPEED.railCruise, (u < SPEED.railCruise ? 18 : 9) * dt) - run.stage.at(run.s).slope * 16 * dt * run.dir);
    setAhead(run, Math.max(SPEED.railMin, ahead(run)));
  }
  const rail = run.rail!;
  // A hop goes to the knight's own right, which is the route's left when it rides back.
  const right = input.x * run.dir, wasRight = before.x * run.dir;
  if (Math.abs(right) > .5 && Math.abs(wasRight) <= .5 && (!run.hop || run.hop.t > .7)) {
    const next = run.stage.rails.filter(r => r.from === rail.from && (r.d - rail.d) * right > 0).sort((a, b) => Math.abs(a.d - rail.d) - Math.abs(b.d - rail.d))[0];
    if (next) { run.rail = next; run.hop = { from: run.d, t: 0 }; events.push('hop'); }
  }
  run.s += run.v * dt;
  let lift = 0;
  if (run.hop) {
    const { from } = run.hop, to = run.rail!.d;
    run.hop.t = Math.min(1, run.hop.t + dt / SPEED.hopSeconds);
    run.d = from + (to - from) * run.hop.t;
    if (Math.abs(to - from) > SPEED.railCatch) lift = Math.sin(run.hop.t * Math.PI) * SPEED.hopHeight;
    if (run.hop.t >= 1) run.hop = null;
  }
  const at = run.stage.at(run.s);
  run.y = at.y + lift;
  if (run.dir > 0 ? run.s >= rail.to : run.s <= rail.from) Object.assign(run, { mode: 'air', rail: null, hop: null, up: at.slope * run.v + SPEED.railOff, railCool: .3, dashed: false } satisfies Partial<SpeedRun>);
}

/** Everything on the route the knight can run into. */
function touch(run: SpeedRun, events: SpeedEvent[]): void {
  const height = run.y - run.stage.at(run.s).y, tall = run.sliding ? SPEED.slideHeight : SPEED.height, afoot = run.mode === 'ground' || run.mode === 'rail';
  run.stage.coins.forEach((coin, i) => {
    if (Math.abs(coin.s - run.s) > 1.6 || run.takenCoins.has(i) || Math.abs(coin.d - run.d) > 1.7 || Math.abs(coin.y - height - .9) > 1.8) return;
    run.takenCoins.add(i); run.energy = Math.min(1, run.energy + SPEED.coinEnergy); events.push('coin');
  });
  if (run.mode === 'ground') {
    if (run.padTime < SPEED.padSeconds - .3 && run.stage.pads.some(p => Math.abs(p.s - run.s) < 2.5 && Math.abs(run.d) < p.half)) {
      run.dir = 1; run.v = Math.max(run.v, SPEED.pad); run.padTime = SPEED.padSeconds; run.shedding = true; events.push('pad');
    }
    const spring = run.stage.springs.find(p => Math.abs(p.s - run.s) < 1.5 && Math.abs(run.d) < p.half);
    if (spring) {
      Object.assign(run, { mode: 'air', up: spring.up, v: spring.forward, guided: !!spring.guided, dir: 1, sliding: false, dashed: false, shedding: false, coyote: 0, buffer: 0 } satisfies Partial<SpeedRun>);
      events.push('spring');
    }
  }
  if (run.mode !== 'homing') run.stage.targets.forEach((t, i) => {
    if (Math.abs(t.s - run.s) > 3 || run.downTargets.has(i) || Math.hypot(t.s - run.s, t.d - run.d, t.y - height - .9) > 1.45 + (afoot && charging(run) ? 1.5 : 0)) return;
    if (!afoot) { run.downTargets.add(i); if (run.stomping) events.push('hit'); else bounce(run, events); }
    else if (charging(run) || run.sliding) { run.downTargets.add(i); events.push('hit'); }
    else hurt(run, events);
  });
  for (const o of run.stage.obstacles) {
    if (Math.abs(o.s - run.s) > .9 || Math.abs(obstacleOffset(o, run.time) - run.d) > o.half + SPEED.radius || height >= o.hi || height + tall <= o.lo) continue;
    hurt(run, events);
  }
  // A gate that is down is a wall: it stops the knight without hurting. A boost held against it stays on, rather than
  // ending and starting again every step.
  for (const g of run.stage.gates) {
    if (run.s < g.s - .6 || run.s > g.s + .4 || Math.abs(run.d) > g.half || height + tall <= gateFoot(g, run.clock, run.downTargets)) continue;
    // Coming back to it from beyond, it holds on that side.
    const back = run.v < 0;
    Object.assign(run, { s: back ? g.s + .4 : g.s - .6, v: back ? Math.max(run.v, 0) : Math.min(run.v, 0), padTime: 0 } satisfies Partial<SpeedRun>);
    if (run.mode === 'homing') Object.assign(run, { mode: 'air', target: null } satisfies Partial<SpeedRun>);
  }
  // Rooms: running on into one's entrance, or back into its exit while that is open; shut, the exit is a wall.
  run.stage.doors.forEach((door, i) => {
    if (run.room !== null || run.mode === 'rail') return;
    const end = door.s + door.length;
    if (run.v >= 0 && run.s >= door.s - .4 && run.s < door.s + 4) walkIn(run, i, 'entrance', events);
    else if (run.v < 0 && run.s <= end + .4 && run.s > end - 4) {
      if (doorOpen(door.room, run.roomStates[i], door.room.plan.exit, null)) walkIn(run, i, 'exit', events);
      else Object.assign(run, { s: end + .45, v: 0, mode: run.mode === 'homing' ? 'air' : run.mode, target: null } satisfies Partial<SpeedRun>);
    }
  });
  while (run.checkpoint + 1 < run.stage.checkpoints.length && run.s >= run.stage.checkpoints[run.checkpoint + 1].s) { run.checkpoint++; events.push('checkpoint'); }
  if (!run.finished && run.s >= run.stage.goal) { run.finished = true; run.boosting = false; run.padTime = 0; events.push('finish'); }
}
/** A hit costs speed and nothing else: the run carries on. */
function hurt(run: SpeedRun, events: SpeedEvent[]): void {
  if (run.invulnerable > 0 || run.finished) return;
  run.hits++; run.invulnerable = SPEED.invulnerable; setAhead(run, Math.min(ahead(run), SPEED.hurt)); run.padTime = 0; run.boosting = run.shedding = false;
  events.push('hurt');
}

/** What the screen shows of a run: a fresh value each frame, since the run itself is changed in place. */
export interface SpeedView { readonly s: number; readonly d: number; readonly v: number; readonly energy: number; readonly time: number; readonly checkpoint: number; readonly coins: number; readonly guards: number; readonly hits: number; readonly falls: number;
  /** Metres from the knight back to the lava while it is being chased, or null. */
  readonly lava: number | null;
}
export function viewSpeedRun(run: SpeedRun): SpeedView {
  const { s, d, v, energy, time, checkpoint, hits, falls, stage } = run;
  return { s, d, v, energy, time, checkpoint, hits, falls, lava: run.lava && s < stage.surges[run.lava.surge].to ? s - run.lava.front : null, coins: run.takenCoins.size, guards: [...run.downTargets].filter(i => stage.targets[i].kind === 'guard').length };
}
