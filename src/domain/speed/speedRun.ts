import { gateFoot, obstacleOffset, type Rail, type SpeedStage } from './speedStage';

/** Starting values follow SilverKnight, the reference the user chose. Metres and seconds. */
export const SPEED = {
  gravity: 38, slopeGravity: 22, jump: 14.8,
  run: 34, boost: 66, boostAccel: 58, boostKick: 14, boostSeconds: 3.6, boostDrop: 80,
  brake: 78, coast: 26, reverse: 12, sideBack: 20,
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
export type SpeedEvent = 'jump' | 'land' | 'boost' | 'slide' | 'stomp' | 'homing' | 'hit' | 'spring' | 'pad' | 'rail' | 'hop' | 'coin' | 'hurt' | 'fall' | 'checkpoint' | 'finish' | 'room';

/** Mutable on purpose: it steps 120 times a second. `y` is the world height of the feet. */
export interface SpeedRun {
  readonly stage: SpeedStage;
  s: number; d: number; y: number; v: number; side: number; up: number;
  mode: 'ground' | 'air' | 'rail' | 'homing';
  sliding: boolean; stomping: boolean; boosting: boolean; shedding: boolean; energy: number;
  rail: Rail | null; hop: { from: number; t: number } | null; railCool: number;
  target: number | null; dashed: boolean;
  padTime: number; invulnerable: number; coyote: number; buffer: number; slideTime: number; homingTime: number;
  readonly downTargets: Set<number>; readonly takenCoins: Set<number>;
  hits: number; falls: number; checkpoint: number; time: number; finished: boolean;
  /** Seconds spent on ground off the road with no way back up to it. */
  stuck: number;
  /** Seconds since the stage opened, running before the first move too: what drop gates keep time by. */
  clock: number;
  held: SpeedInput;
  /** The door (in `stage.doors`) the knight has stopped at to go into its room, or null on the road. */
  room: number | null;
  /** Doors whose rooms have been walked out of: the run goes on past them. */
  readonly rooms: Set<number>;
}
export function createSpeedRun(stage: SpeedStage): SpeedRun {
  const { s } = stage.checkpoints[0];
  return {
    stage, s, d: 0, y: stage.at(s).y, v: 0, side: 0, up: 0, mode: 'ground',
    sliding: false, stomping: false, boosting: false, shedding: false, energy: 1, rail: null, hop: null, railCool: 0, target: null, dashed: false,
    padTime: 0, invulnerable: 0, coyote: 0, buffer: 0, slideTime: 0, homingTime: 0,
    downTargets: new Set(), takenCoins: new Set(), hits: 0, falls: 0, checkpoint: 0, time: 0, clock: 0, finished: false, held: NO_INPUT, stuck: 0, room: null, rooms: new Set(),
  };
}
const toward = (a: number, b: number, by: number) => Math.abs(b - a) <= by ? b : a + Math.sign(b - a) * by;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const targetY = ({ stage }: SpeedRun, i: number) => stage.at(stage.targets[i].s).y + stage.targets[i].y;
/** The boost, or the moment after a pad: what breaks guards on foot. */
export const charging = (run: SpeedRun): boolean => run.boosting || run.padTime > 0;

/** Which way along the route the knight faces: back once it is running back. */
const facing = (run: SpeedRun) => run.v < -1 ? -1 : 1;
/** The nearest thing in front of the knight, the way it faces, that a homing dash would take, or null. */
export function homingTarget(run: SpeedRun): number | null {
  if (run.mode !== 'air' || run.stomping) return null;
  let best: number | null = null, range: number = SPEED.homingRange;
  run.stage.targets.forEach((t, i) => {
    const ahead = (t.s - run.s) * facing(run);
    if (run.downTargets.has(i) || ahead < .5 || ahead > SPEED.homingRange || Math.abs(t.d - run.d) > 8) return;
    const distance = Math.hypot(ahead, t.d - run.d, targetY(run, i) - run.y - 1);
    if (distance < range) { best = i; range = distance; }
  });
  return best;
}

/** Puts the run at a checkpoint. Everything past it is back in place, so a missed crystal crossing can be tried again. */
export function restartAt(run: SpeedRun, checkpoint: number): void {
  const { s } = run.stage.checkpoints[checkpoint];
  Object.assign(run, {
    checkpoint, s, d: 0, y: run.stage.at(s).y, v: 0, side: 0, up: 0, mode: 'ground', sliding: false, stomping: false, boosting: false, shedding: false,
    rail: null, hop: null, railCool: 0, target: null, dashed: false, padTime: 0, buffer: 0, coyote: 0, invulnerable: 1.2, energy: Math.max(run.energy, .6), stuck: 0,
  } satisfies Partial<SpeedRun>);
  for (const i of run.downTargets) if (run.stage.targets[i].s > s) run.downTargets.delete(i);
  for (const i of run.takenCoins) if (run.stage.coins[i].s > s) run.takenCoins.delete(i);
  for (const i of run.rooms) if (run.stage.doors[i].s > s) run.rooms.delete(i);
  run.room = null;
}

/** Back on the road out of a room, a step past its door and running on; the time spent in it counts. */
export function leaveRoom(run: SpeedRun, seconds: number): void {
  if (run.room === null) return;
  const s = run.stage.doors[run.room].s + 1.5;
  run.rooms.add(run.room);
  Object.assign(run, { room: null, s, d: 0, y: run.stage.at(s).y, v: SPEED.run * .5, mode: 'ground', time: run.time + seconds } satisfies Partial<SpeedRun>);
}

/** Advances a frame in equal steps of at most 1/120 s, so movement stays smooth at any refresh rate. */
export function stepSpeedRun(run: SpeedRun, input: SpeedInput, dt: number): SpeedEvent[] {
  const events: SpeedEvent[] = [], count = Math.max(1, Math.ceil(dt / STEP - 1e-6));
  for (let i = 0; i < count; i++) step(run, input, dt / count, events);
  return events;
}

/**
 * Side-on, the route runs across the screen with the way on to the right, so right is on and left is back. Up still
 * runs on too, whichever of the two is pushed further.
 */
function sideOn(input: SpeedInput): SpeedInput {
  return { ...input, x: 0, y: Math.abs(input.x) > Math.abs(input.y) ? input.x : input.y };
}

function step(run: SpeedRun, raw: SpeedInput, dt: number, events: SpeedEvent[]): void {
  const input = run.finished ? { ...NO_INPUT, y: -1 } : run.stage.side(run.s) ? sideOn(raw) : raw, before = run.held;
  const pressed = { jump: input.jump && !before.jump, attack: input.attack && !before.attack, slide: input.slide && !before.slide };
  run.held = input; run.clock += dt;
  // At a room's door the road waits: the room is played in its own scene.
  if (run.room !== null) return;
  // The clock starts with the first move.
  if (!run.finished && (run.time > 0 || run.v !== 0 || run.mode !== 'ground')) run.time += dt;
  for (const timer of ['padTime', 'invulnerable', 'coyote', 'buffer', 'railCool'] as const) run[timer] = Math.max(0, run[timer] - dt);
  if (pressed.jump) run.buffer = BUFFER;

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
  run.stuck = trapped(run) ? run.stuck + dt : 0;
  if (run.y < run.stage.at(run.s).y - FALL || run.stuck > TRAPPED) { run.falls++; events.push('fall'); restartAt(run, run.checkpoint); }
}

function boost(run: SpeedRun, input: SpeedInput, dt: number, events: SpeedEvent[]): void {
  const was = run.boosting;
  run.boosting = input.boost && !run.sliding && !run.stomping && run.mode !== 'homing' && run.energy > 0 && (was || run.energy > .08);
  if (run.boosting) {
    run.energy = Math.max(0, run.energy - dt / SPEED.boostSeconds); run.shedding = false;
    if (!was) {
      run.v = Math.max(run.v, Math.min(Math.max(run.v, 30) + SPEED.boostKick, SPEED.boost));
      if (run.mode === 'air') run.up = Math.max(run.up, 0);
      events.push('boost');
    }
    run.v = Math.max(run.v, Math.min(SPEED.boost, run.v + SPEED.boostAccel * dt));
  } else {
    if (was) run.shedding = true;
    if (!input.boost) run.energy = Math.min(1, run.energy + dt * .06);
  }
  // Letting go drops back to a run at once. A slide or a pad keeps the speed.
  if (run.shedding && !run.sliding && run.padTime <= 0) {
    const floor = run.mode === 'rail' ? SPEED.railCruise : SPEED.run;
    if (run.v > floor) run.v = Math.max(floor, run.v - SPEED.boostDrop * dt);
    else run.shedding = false;
  }
}

/** Sideways is for changing lanes, and the kerb holds: only a gap ahead can be fallen into. */
function steer(run: SpeedRun, input: SpeedInput, dt: number): void {
  // Side-on, the stick only runs and the knight is drawn back onto the line it is seen along.
  if (run.stage.side(run.s)) { run.side = 0; run.d = toward(run.d, 0, 20 * dt); return; }
  const most = run.boosting ? SPEED.boostSide : 5 + (SPEED.side - 5) * clamp(Math.abs(run.v) / 20, 0, 1), half = run.stage.laneHalf(run.s) - SPEED.edge;
  run.side = toward(run.side, input.x * most * (run.sliding ? .5 : 1), SPEED.sidePull * dt);
  run.d += run.side * dt;
  if (Math.abs(run.d) > half) { run.d = toward(run.d, Math.sign(run.d) * half, 20 * dt); if (run.side * run.d > 0) run.side = 0; }
}

function runOnRoad(run: SpeedRun, input: SpeedInput, dt: number, events: SpeedEvent[]): void {
  if (input.slide && !run.sliding && run.v > 6) { run.sliding = true; run.slideTime = 0; if (run.v < 30) run.v += SPEED.slideKick; events.push('slide'); }
  if (run.sliding) {
    run.slideTime += dt; run.v -= SPEED.slideDrag * dt;
    const under = run.stage.obstacles.some(o => o.kind === 'high' && Math.abs(o.s - run.s) < 1.5)
      || run.stage.gates.some(g => g.kind === 'drop' && Math.abs(g.s - run.s) < 1.5 && gateFoot(g, run.clock, run.downTargets) < SPEED.height);
    if ((!input.slide && run.slideTime > .3 && !under) || run.v < 3.5) run.sliding = false;
  } else if (!run.boosting) {
    if (input.y > .15) {
      if (run.v < 0) run.v = toward(run.v, 0, SPEED.brake * dt);
      else if (run.v < SPEED.run) run.v = Math.min(SPEED.run, run.v + (run.v < 12 ? 32 : run.v < 24 ? 17 : 8) * input.y * dt);
      else run.v -= 4.5 * dt;
    } else if (input.y < -.3) {
      // Side-on, back is only the other way along the screen, and runs as on does.
      if (run.stage.side(run.s) && !run.finished && run.v <= 0) run.v = Math.max(-SPEED.sideBack, run.v + (run.v > -12 ? 32 : 17) * input.y * dt);
      else run.v = toward(run.v, run.finished ? 0 : -SPEED.reverse, SPEED.brake * dt);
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
  else if (!run.dashed) Object.assign(run, { dashed: true, buffer: 0, v: Math.max(run.v, SPEED.airDash), up: Math.max(run.up, 2) } satisfies Partial<SpeedRun>);
  else return;
  events.push('homing');
}

function fly(run: SpeedRun, input: SpeedInput, dt: number, events: SpeedEvent[]): void {
  const { stage } = run;
  if (!run.stomping) run.up -= SPEED.gravity * dt;
  if (stage.side(run.s)) {
    // Side-on, the knight can be steered back the way it came in the air as on foot.
    if (input.y < -.3) run.v = toward(run.v, run.finished ? 0 : -SPEED.sideBack, 40 * dt);
    else if (input.y > .15 && run.v < SPEED.run) run.v = Math.min(SPEED.run, run.v + (run.v < 0 ? 40 : 10) * dt);
  } else if (input.y < -.3) run.v = toward(run.v, 0, 40 * dt);
  else if (input.y > .15 && run.v < SPEED.run) run.v = Math.min(SPEED.run, run.v + 10 * dt);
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
    Object.assign(run, { mode: 'rail', rail, hop: { from: run.d, t: 0 }, y: ground, up: 0, side: 0, stomping: false, dashed: false, v: Math.max(run.v, SPEED.railMin) } satisfies Partial<SpeedRun>);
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
  const i = run.target!, t = run.stage.targets[i], ds = t.s - run.s, dd = t.d - run.d, dy = targetY(run, i) - 1 - run.y, distance = Math.hypot(ds, dd, dy), move = Math.max(SPEED.homing, run.v) * dt;
  run.homingTime += dt;
  if (distance <= move + .6) { run.downTargets.add(i); bounce(run, events); return; }
  run.s += ds / distance * move; run.d += dd / distance * move; run.y += dy / distance * move;
}
function bounce(run: SpeedRun, events: SpeedEvent[]): void {
  Object.assign(run, { mode: 'air', target: null, up: SPEED.bounceUp, v: SPEED.bounceForward * facing(run), side: 0, dashed: false, shedding: false, coyote: 0 } satisfies Partial<SpeedRun>);
  events.push('hit');
}

function rideRail(run: SpeedRun, input: SpeedInput, before: SpeedInput, dt: number, events: SpeedEvent[]): void {
  if (run.buffer > 0) { jump(run, events); return; }
  if (!run.boosting) {
    run.v = toward(run.v, SPEED.railCruise, (run.v < SPEED.railCruise ? 18 : 9) * dt) - run.stage.at(run.s).slope * 16 * dt;
    run.v = Math.max(SPEED.railMin, run.v);
  }
  const rail = run.rail!;
  if (Math.abs(input.x) > .5 && Math.abs(before.x) <= .5 && (!run.hop || run.hop.t > .7)) {
    const next = run.stage.rails.filter(r => r.from === rail.from && (r.d - rail.d) * input.x > 0).sort((a, b) => Math.abs(a.d - rail.d) - Math.abs(b.d - rail.d))[0];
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
  if (run.s >= rail.to) Object.assign(run, { mode: 'air', rail: null, hop: null, up: at.slope * run.v + SPEED.railOff, railCool: .3, dashed: false } satisfies Partial<SpeedRun>);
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
      run.v = Math.max(run.v, SPEED.pad); run.padTime = SPEED.padSeconds; run.shedding = true; events.push('pad');
    }
    const spring = run.stage.springs.find(p => Math.abs(p.s - run.s) < 1.5 && Math.abs(run.d) < p.half);
    if (spring) {
      Object.assign(run, { mode: 'air', up: spring.up, v: spring.forward, sliding: false, dashed: false, shedding: false, coyote: 0, buffer: 0 } satisfies Partial<SpeedRun>);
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
  run.stage.doors.forEach((door, i) => {
    if (run.room !== null || run.rooms.has(i) || run.s < door.s - .5 || run.s > door.s + 6) return;
    Object.assign(run, {
      room: i, s: door.s - .5, d: 0, y: run.stage.at(door.s - .5).y, v: 0, up: 0, side: 0, mode: 'ground',
      boosting: false, sliding: false, stomping: false, padTime: 0, target: null, rail: null, hop: null,
    } satisfies Partial<SpeedRun>);
    events.push('room');
  });
  while (run.checkpoint + 1 < run.stage.checkpoints.length && run.s >= run.stage.checkpoints[run.checkpoint + 1].s) { run.checkpoint++; events.push('checkpoint'); }
  if (!run.finished && run.s >= run.stage.goal) { run.finished = true; run.boosting = false; run.padTime = 0; events.push('finish'); }
}
/** A hit costs speed and nothing else: the run carries on. */
function hurt(run: SpeedRun, events: SpeedEvent[]): void {
  if (run.invulnerable > 0 || run.finished) return;
  run.hits++; run.invulnerable = SPEED.invulnerable; run.v = Math.min(run.v, SPEED.hurt); run.padTime = 0; run.boosting = run.shedding = false;
  events.push('hurt');
}

/** What the screen shows of a run: a fresh value each frame, since the run itself is changed in place. */
export interface SpeedView { readonly s: number; readonly d: number; readonly v: number; readonly energy: number; readonly time: number; readonly checkpoint: number; readonly coins: number; readonly guards: number; readonly hits: number; readonly falls: number }
export function viewSpeedRun(run: SpeedRun): SpeedView {
  const { s, d, v, energy, time, checkpoint, hits, falls, stage } = run;
  return { s, d, v, energy, time, checkpoint, hits, falls, coins: run.takenCoins.size, guards: [...run.downTargets].filter(i => stage.targets[i].kind === 'guard').length };
}
