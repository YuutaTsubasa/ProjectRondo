import { TOWNS, nearestRoad } from '../continent/continent';
import { clamp, rng, type MinigameResult } from './minigame';

/**
 * 沙漠機車: four bikes, three laps of a sand circuit round 綠洲之都. Throttle on; steer across the road round cacti
 * and rocks, ride the glowing strips for a boost and the ramps, which carry you over anything in the way.
 *
 * The circuit rings the town out past its palms (they stand 85–113 m from its middle), where the land climbs out of
 * the oasis's hollow: the road is banked by the hollow's own rim. It runs clockwise on the map (the town on the
 * right), so every bend is a right-hander. Course units are metres: `s` runs along the centre line from the start
 * line, `l` across it, positive to the rider's right, which is the inside of the bend. The inside line is shorter.
 */
const town = TOWNS.find(t => t.id === 'oasis')!;
export const BIKE = {
  /** The centre line: this far from the town's middle, swelling in and out `wobble` m three times a lap. */
  radius: 123, wobble: 3, bulges: 3, bulgePhase: .6,
  /** Where the start line stands, as a bearing from the town's middle (atan2 of x and z; +X is west). */
  startBearing: .095,
  halfWidth: 4.5, laps: 3, bikeHalf: .35,
  /** Top speed, throttle and brake (m/s, m/s²); the bars steer across at up to `steer` m/s. */
  top: 40, accel: 15, brake: 28, steer: 7.5, steerResponse: 12, airSteer: .35,
  /** A crash: down to `crash` m/s, wobbling and unsteerable for `crashTime`. */
  crash: 8, crashTime: 1,
  boost: 12, boostTime: 1.6, boostAccel: 2,
  /** A ramp's flight: how long and how high at its top. */
  air: .85, airHeight: 1.6,
  countdown: 3, finishHold: 3, timeLimit: 150,
  /** Riders' tops, how far ahead they look, how often they fail to see a hazard, and how much they want a boost. */
  rivals: [
    { top: 35.5, look: 30, miss: .12, boost: 2 },
    { top: 37, look: 34, miss: .09, boost: 4 },
    { top: 38.3, look: 38, miss: .06, boost: 6 },
  ],
  /** An S needs first place in this many seconds. */
  par: 57,
} as const;

// ---- The circuit ----------------------------------------------------------------------------------------------

const SAMPLES = 1440;
/** The centre line, sampled evenly by bearing, with the distance along it to each sample. */
const CENTRE = (() => {
  const xs = new Float64Array(SAMPLES + 1), zs = new Float64Array(SAMPLES + 1), along = new Float64Array(SAMPLES + 1);
  for (let i = 0; i <= SAMPLES; i++) {
    // Clockwise on the map: the bearing falls as the race goes on.
    const bearing = BIKE.startBearing - i / SAMPLES * Math.PI * 2;
    const r = BIKE.radius + BIKE.wobble * Math.sin(BIKE.bulges * bearing + BIKE.bulgePhase);
    xs[i] = town.x + Math.sin(bearing) * r; zs[i] = town.z + Math.cos(bearing) * r;
    if (i) along[i] = along[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  }
  // Curvature at each sample, positive turning right: the heading's change per metre.
  const heading = (i: number) => Math.atan2(xs[(i + 1) % SAMPLES] - xs[i % SAMPLES], zs[(i + 1) % SAMPLES] - zs[i % SAMPLES]);
  const bend = new Float64Array(SAMPLES + 1);
  for (let i = 0; i <= SAMPLES; i++) {
    const a = heading((i + SAMPLES - 1) % SAMPLES), b = heading(i % SAMPLES), turn = Math.atan2(Math.sin(a - b), Math.cos(a - b));
    // A right turn lowers the heading atan2(x, z) (east is -X), so a fall in heading is a positive bend.
    bend[i] = turn / (along[1] - along[0]);
  }
  return { xs, zs, along, bend };
})();
/** One lap, metres. */
export const LAP = CENTRE.along[SAMPLES];
export const RACE_LENGTH = LAP * BIKE.laps;
const wrap = (s: number) => ((s % LAP) + LAP) % LAP;

export interface CourseFrame {
  readonly x: number; readonly z: number;
  /** The way the race runs, and the rider's right (the inside), both level and of unit length. */
  readonly tx: number; readonly tz: number; readonly rx: number; readonly rz: number;
  /** 1/m, positive bending right. */
  readonly bend: number;
}
/** The centre line at `s` metres from the start line (any lap). */
export function courseFrame(s: number): CourseFrame {
  const at = wrap(s), { xs, zs, along, bend } = CENTRE;
  let lo = 0, hi = SAMPLES;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (along[mid] <= at) lo = mid; else hi = mid; }
  const f = (at - along[lo]) / (along[hi] - along[lo]), dx = xs[hi] - xs[lo], dz = zs[hi] - zs[lo], d = Math.hypot(dx, dz);
  const tx = dx / d, tz = dz / d;
  return { x: xs[lo] + dx * f, z: zs[lo] + dz * f, tx, tz, rx: -tz, rz: tx, bend: bend[lo] + (bend[hi] - bend[lo]) * f };
}
/** A course point in the world. */
export function coursePoint(s: number, l: number): { x: number; z: number } {
  const c = courseFrame(s);
  return { x: c.x + c.rx * l, z: c.z + c.rz * l };
}
/** Where the continent's roads cross the circuit, as distances along it. */
export const ROAD_CROSSINGS: readonly number[] = (() => {
  const found: number[] = [];
  let inside = false, enter = 0;
  for (let s = 0; s <= LAP; s += .5) {
    const c = courseFrame(s), near = nearestRoad(c.x, c.z).distance < 4;
    if (near && !inside) enter = s;
    if (!near && inside) found.push((enter + s) / 2);
    inside = near;
  }
  return found;
})();
/** Whether a world point lies on the circuit's road or within `margin` of its edges: for keeping scenery off it. */
export function onDesertCourse(x: number, z: number, margin = 0): boolean {
  const d = Math.hypot(x - town.x, z - town.z);
  if (Math.abs(d - BIKE.radius) > BIKE.wobble + BIKE.halfWidth + margin + 1) return false;
  // Near enough the ring: measure from the nearest centre sample.
  const { xs, zs } = CENTRE;
  let best = Infinity;
  for (let i = 0; i < SAMPLES; i++) best = Math.min(best, (xs[i] - x) ** 2 + (zs[i] - z) ** 2);
  return Math.sqrt(best) <= BIKE.halfWidth + margin;
}

// ---- What lies on the road ------------------------------------------------------------------------------------

export type ThingKind = 'cactus' | 'rock' | 'boost' | 'ramp';
/** Something on the road: from `s` for `length` m along it, `half` m either side of `l`. */
export interface Thing { readonly kind: ThingKind; readonly s: number; readonly l: number; readonly half: number; readonly length: number }
const SIZE: Record<ThingKind, { half: number; length: number }> = { cactus: { half: .55, length: 0 }, rock: { half: .8, length: 0 }, boost: { half: 1.1, length: 6 }, ramp: { half: 1.3, length: 3.5 } };
const thing = (kind: ThingKind, s: number, l: number): Thing => ({ kind, s, l, ...SIZE[kind] });
/** Where a thing acts: a hazard at its middle, a boost strip halfway along, a ramp at its lip. */
export const triggerOf = (t: Thing) => t.s + (t.kind === 'ramp' ? t.length : t.length / 2);
const hazard = (t: Thing) => t.kind === 'cactus' || t.kind === 'rock';
/** The road a bike's middle can use. */
const EDGE = BIKE.halfWidth - .45;

/** The widest stretch across the road at `s` a bike can pass through untouched by the hazards there. */
export function freeWidth(things: readonly Thing[], s: number, within = .5): number {
  const spans = things.filter(t => hazard(t) && Math.abs(wrap(t.s - s + LAP / 2) - LAP / 2) <= within)
    .map(t => [t.l - t.half - BIKE.bikeHalf, t.l + t.half + BIKE.bikeHalf] as const).sort((a, b) => a[0] - b[0]);
  let widest = 0, from = -EDGE;
  for (const [a, b] of spans) { widest = Math.max(widest, Math.min(a, EDGE) - from); from = Math.max(from, b); }
  return Math.max(widest, EDGE - from);
}

/**
 * The circuit's furniture, the same every race so it can be learned: something every 40–70 m, none by the start
 * or where a road crosses. Singles and staggered pairs of cacti and rocks, boost strips, and ramps with a rockfall
 * after them that leaves one gap: fly over it from the ramp, or thread the gap.
 */
export function layCourse(seed = 2): Thing[] {
  const random = rng(seed), things: Thing[] = [];
  const clear = (s: number) => s > 45 && s < LAP - 30 && ROAD_CROSSINGS.every(r => Math.abs(wrap(s - r + LAP / 2) - LAP / 2) > 14);
  const across = (margin: number) => (random() * 2 - 1) * (BIKE.halfWidth - margin);
  const rocky = () => (random() < .5 ? 'cactus' : 'rock') as ThingKind;
  for (let s = 70; s < LAP - 40; s += 40 + random() * 30) {
    if (!clear(s)) continue;
    const roll = random();
    if (roll < .2) things.push(thing('boost', s, across(1.3)));
    else if (roll < .36 && clear(s + 18)) {
      const ramp = across(1.5), gap = clamp(-ramp + (random() - .5) * 2, -EDGE + .9, EDGE - .9);
      things.push(thing('ramp', s, ramp));
      for (let l = -BIKE.halfWidth + .4; l <= BIKE.halfWidth - .4; l += 1.5) if (Math.abs(l - gap) > 1.95) things.push(thing('rock', s + 16, l));
      s += 12;
    } else if (roll < .64) things.push(thing(rocky(), s, across(.9)));
    else {
      // Two, staggered, leaving room to weave between or round them.
      for (let tries = 0; tries < 20; tries++) {
        const pair = [thing(rocky(), s, across(.9)), thing(rocky(), s + random() * 7, across(.9))];
        if (Math.abs(pair[0].l - pair[1].l) > 2 && freeWidth(pair, s, 8) >= 1.6) { things.push(...pair); break; }
      }
    }
  }
  return things;
}
/** The circuit everyone races. */
export const DESERT_COURSE: readonly Thing[] = layCourse();

// ---- Riders ---------------------------------------------------------------------------------------------------

export interface Rider {
  /** Distance raced, from the start line (negative on the grid), and across the road. */
  s: number; l: number;
  speed: number; slide: number;
  /** Seconds left in the air, of a crash, of a boost. */
  air: number; crashed: number; boosted: number;
  top: number; crashes: number; finished: number | null;
  /** Where its planner aims across the road. */
  aim: number;
}
export interface RivalBrain { readonly look: number; readonly miss: number; readonly boost: number; readonly seen: Map<string, boolean> }
export type BikePhase = 'count' | 'race' | 'done' | 'over';
export type BikeEvent = 'count' | 'go' | 'boost' | 'ramp' | 'land' | 'crash' | 'lap' | 'final-lap' | 'finish';
export interface BikeInput { readonly steer: number; readonly brake: boolean }
export interface BikeState {
  phase: BikePhase; timer: number; time: number;
  /** You first, then the three rivals. */
  riders: Rider[]; brains: RivalBrain[];
  place: number; lap: number;
  call: { text: string; until: number } | null;
  events: BikeEvent[];
  random: () => number;
}

const rider = (s: number, l: number, top: number): Rider => ({ s, l, speed: 0, slide: 0, air: 0, crashed: 0, boosted: 0, top, crashes: 0, finished: null, aim: l });
/** The lap a rider is on, from 1; the laps after the last mean it has finished. */
export const lapOf = (r: Rider) => (r.s < 0 ? 1 : Math.floor(r.s / LAP) + 1);
/** Height above the road while flying off a ramp. */
export function airHeight(r: Rider): number { const p = 1 - r.air / BIKE.air; return r.air > 0 ? 4 * BIKE.airHeight * p * (1 - p) : 0; }

export function createBikeRace(seed: number): BikeState {
  const random = rng(seed);
  // A grid of two rows behind the line, you at the back on the inside.
  const grid: [number, number][] = [[-11, 1.8], [-4, -1.8], [-4, 1.8], [-11, -1.8]];
  const riders = [rider(grid[0][0], grid[0][1], BIKE.top), ...BIKE.rivals.map((r, i) => rider(grid[i + 1][0], grid[i + 1][1], r.top))];
  return {
    phase: 'count', timer: 0, time: 0, riders, place: 4, lap: 1, call: { text: '3', until: 1 }, events: [], random,
    brains: BIKE.rivals.map(r => ({ look: r.look, miss: r.miss, boost: r.boost, seen: new Map() })),
  };
}

/**
 * Where across the road a rider should be, looking `look` m ahead: clear of hazards (unless a ramp will carry it
 * over them), onto boosts and ramps if it can reach them, past slower bikes, and a little to the inside.
 */
export function planLine(state: BikeState, who: number, look: number, options: { readonly boost?: number; readonly ignore?: (key: string) => boolean } = {}): number {
  const r = state.riders[who], v = Math.max(r.speed, 10), boostWant = options.boost ?? 5;
  const ahead: { t: Thing; d: number; key: string }[] = [];
  DESERT_COURSE.forEach((t, i) => {
    const at = triggerOf(t), d = wrap(at - r.s);
    if (d > 0 && d <= look) { const key = `${Math.floor((r.s + d) / LAP)}:${i}`; if (!options.ignore?.(key)) ahead.push({ t, d, key }); }
  });
  ahead.sort((a, b) => a.d - b.d);
  let best = r.aim, bestCost = Infinity;
  for (let c = -EDGE; c <= EDGE + 1e-6; c += .25) {
    // The line from here to c, as far as the bars can swing it by each distance ahead (they take a moment to bite).
    const lateral = (d: number) => { const reach = BIKE.steer * .7 * Math.max(0, d / v - .08); return r.l + clamp(c - r.l, -reach, reach); };
    let cost = .12 * Math.abs(c - r.l) + .3 * Math.abs(c - r.aim) - .06 * c, flyUntil = r.air * v;
    for (const { t, d } of ahead) {
      if (d < flyUntil) continue;
      const off = Math.abs(lateral(d) - t.l);
      if (hazard(t)) { if (off < t.half + BIKE.bikeHalf + .3) cost += 60 * (2 - d / look); }
      // Count on a ramp or a strip only well inside it: a ramp half-missed leaves the rocks behind it waiting.
      else if (t.kind === 'ramp') { if (off < t.half - .5) { flyUntil = d + v * BIKE.air; cost -= 3; } }
      else if (off < t.half - .3) cost -= boostWant;
    }
    for (const [k, o] of state.riders.entries()) {
      const gap = o.s - r.s;
      if (k !== who && gap > 0 && gap < 14 && o.speed < r.speed + 2 && Math.abs(lateral(gap) - o.l) < 1.1) cost += 6;
    }
    if (cost < bestCost) { bestCost = cost; best = c; }
  }
  return best;
}
/** The bars to reach a line across the road. */
export const steerToward = (r: Rider, target: number) => clamp((target - r.l) * .9 - r.slide * .12, -1, 1);

function flash(s: BikeState, text: string, seconds: number): void { s.call = { text, until: s.time + seconds }; }

/** One rider's step: throttle or brake, bars, what it meets, and the lap line. */
function ride(s: BikeState, who: number, input: BikeInput, dt: number): void {
  const r = s.riders[who], you = who === 0;
  r.air = Math.max(0, r.air - dt); r.crashed = Math.max(0, r.crashed - dt); r.boosted = Math.max(0, r.boosted - dt);
  const top = r.top + (r.boosted > 0 ? BIKE.boost : 0);
  if (r.finished !== null && you) r.speed = Math.max(10, r.speed - BIKE.brake * .5 * dt);
  else if (input.brake) r.speed = Math.max(0, r.speed - BIKE.brake * dt);
  else if (r.speed > top) r.speed = Math.max(top, r.speed - BIKE.accel * dt);
  else r.speed = Math.min(top, r.speed + BIKE.accel * (r.boosted > 0 ? BIKE.boostAccel : 1) * (r.crashed > 0 ? .4 : 1) * dt);
  // The bars: an unsteerable wobble in a crash, little grip in the air.
  const want = r.crashed > 0 ? 0 : input.steer * BIKE.steer * Math.min(1, r.speed / 10) * (r.air > 0 ? BIKE.airSteer : 1);
  r.slide += (want - r.slide) * Math.min(1, BIKE.steerResponse * dt);
  r.l += r.slide * dt;
  if (Math.abs(r.l) > EDGE) { r.l = clamp(r.l, -EDGE, EDGE); r.slide = 0; }
  // Along: the inside of the bend is shorter, so the same speed covers more of the centre line there.
  const from = r.s, bend = courseFrame(r.s).bend;
  r.s += r.speed * dt / Math.max(.8, 1 - bend * r.l);
  for (const t of DESERT_COURSE) {
    const at = triggerOf(t), k = Math.floor((from - at) / LAP) + 1;
    if (at + k * LAP > r.s) continue;
    const off = Math.abs(r.l - t.l);
    if (hazard(t)) {
      if (r.air > 0 || off >= t.half + BIKE.bikeHalf) continue;
      r.crashed = BIKE.crashTime; r.speed = Math.min(r.speed, BIKE.crash); r.slide = 0; r.boosted = 0; r.crashes++;
      if (you) s.events.push('crash');
    } else if (t.kind === 'boost' && off < t.half) {
      r.boosted = BIKE.boostTime;
      if (you) { s.events.push('boost'); flash(s, '衝刺！', .9); }
    } else if (t.kind === 'ramp' && off < t.half && r.air === 0) {
      r.air = BIKE.air;
      if (you) s.events.push('ramp');
    }
  }
  // The lap line.
  if (r.finished === null && r.s >= RACE_LENGTH) r.finished = s.time - (r.s - RACE_LENGTH) / Math.max(1, r.speed);
}

/** Bikes side by side nudge apart rather than pass through each other. */
function jostle(s: BikeState): void {
  const rs = s.riders;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    if (a.air > 0 || b.air > 0 || Math.abs(a.s - b.s) > 1.8) continue;
    const dl = b.l - a.l, overlap = .95 - Math.abs(dl);
    if (overlap <= 0) continue;
    const push = overlap / 2 * (dl >= 0 ? 1 : -1);
    a.l = clamp(a.l - push, -EDGE, EDGE); b.l = clamp(b.l + push, -EDGE, EDGE);
  }
}

function standing(s: BikeState): number {
  const you = s.riders[0];
  if (you.finished !== null) return 1 + s.riders.slice(1).filter(r => r.finished !== null && r.finished < you.finished!).length;
  return 1 + s.riders.slice(1).filter(r => r.finished !== null || r.s > you.s).length;
}

export function stepBikeRace(s: BikeState, input: BikeInput, dt: number): BikeState {
  s.events = [];
  if (s.phase === 'over') return s;
  s.timer += dt;
  if (s.phase === 'count') {
    const before = Math.ceil(BIKE.countdown - s.timer + dt), now = Math.ceil(BIKE.countdown - s.timer);
    if (s.timer >= BIKE.countdown) { s.phase = 'race'; s.timer = 0; s.events.push('go'); flash(s, 'GO!', 1); }
    else { if (now !== before || s.timer === dt) s.events.push('count'); s.call = { text: `${now}`, until: s.time + 1 }; }
    return s;
  }
  s.time += dt;
  const you = s.riders[0], lapBefore = lapOf(you), airBefore = you.air > 0;
  ride(s, 0, s.phase === 'done' ? { steer: input.steer, brake: false } : input, dt);
  s.brains.forEach((brain, i) => {
    const who = i + 1, r = s.riders[who];
    // A rival decides, the first time it sees each hazard on each lap, whether it has seen it at all.
    const ignore = (key: string) => { let missed = brain.seen.get(key); if (missed === undefined) brain.seen.set(key, missed = s.random() < brain.miss); return missed; };
    r.aim = planLine(s, who, brain.look, { boost: brain.boost, ignore });
    ride(s, who, { steer: steerToward(r, r.aim), brake: false }, dt);
  });
  jostle(s);
  if (airBefore && you.air === 0) s.events.push('land');
  const lap = lapOf(you);
  if (s.phase === 'race') {
    if (lap > lapBefore && lap <= BIKE.laps) {
      s.lap = lap; s.events.push(lap === BIKE.laps ? 'final-lap' : 'lap');
      flash(s, lap === BIKE.laps ? '最後一圈' : `第 ${lap} 圈`, 1.6);
    }
    s.place = standing(s);
    if (you.finished !== null) { s.phase = 'done'; s.timer = 0; s.events.push('finish'); flash(s, `第 ${s.place} 名`, BIKE.finishHold + 1); }
    else if (s.time >= BIKE.timeLimit) { s.phase = 'over'; s.place = 4; }
  } else if (s.phase === 'done' && s.timer >= BIKE.finishHold) s.phase = 'over';
  return s;
}

export function bikeHud(s: BikeState): { score: string; status: string; call?: string } {
  const you = s.riders[0], call = s.call && s.time < s.call.until ? s.call.text : s.phase === 'count' ? s.call?.text : undefined;
  const status = s.phase === 'count' ? `${BIKE.laps} 圈賽` : you.finished !== null ? `完成 ${you.finished.toFixed(1)} 秒`
    : `第 ${Math.min(BIKE.laps, lapOf(you))}／${BIKE.laps} 圈　${Math.round(you.speed * 3.6)} km/h　${s.time.toFixed(1)} 秒`;
  return { score: `第 ${s.place} 名`, status, call };
}

export function bikeResult(s: BikeState): MinigameResult | null {
  if (s.phase !== 'over') return null;
  const you = s.riders[0];
  if (you.finished === null) return { score: Math.round(Math.min(you.s, RACE_LENGTH) / 10), grade: 'C', line: `未完賽，撞到 ${you.crashes} 次` };
  const time = you.finished, place = s.place;
  const score = Math.max(0, Math.round((5 - place) * 500 + (BIKE.par - time) * 30 - you.crashes * 40));
  return { score, grade: place === 1 ? (time <= BIKE.par ? 'S' : 'A') : place === 2 ? 'B' : 'C', line: `第 ${place} 名，${time.toFixed(1)} 秒，撞到 ${you.crashes} 次` };
}
