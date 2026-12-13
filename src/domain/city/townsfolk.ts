import type { PlanPoint } from './cityPlan';
import type { WalkGrid } from './cityWalks';

/**
 * A house's front step, facing the street. Where they are known, `yaw` is the way out of its door (atan2 of x and z)
 * and `y` the height of its floor.
 */
export interface Home { readonly x: number; readonly z: number; readonly yaw?: number; readonly y?: number }
/** Somewhere to spend a while: standing at a stall or sitting on a seat, facing `yaw` (atan2 of the facing's x and z). */
export interface Spot {
  readonly kind: 'stall' | 'seat';
  /** Where the walk ends. */
  readonly approach: PlanPoint;
  /** Where the person stays, and its height above the walk's end. */
  readonly x: number; readonly z: number; readonly lift: number; readonly yaw: number;
}
export type Pose = 'walk' | 'stand' | 'sit';
/** One townsperson out of doors, as the renderer needs them. */
export interface Walker {
  readonly id: number;
  /** Which model and how tall, fixed per person. */
  readonly look: number; readonly scale: number;
  x: number; y: number; z: number; yaw: number;
  pose: Pose;
  /** Stride cycle in radians, while walking. */
  stride: number;
  /** How much of them is seen: 0 inside the doorway, 1 out in the street. */
  fade: number;
  /** How far down onto a seat, while sitting: 0 standing to 1 seated. */
  seat: number;
}

/** Each spot is one person's place: a stall has two, side by side. */
const MAX_OUT = 64, SPOT_SLOTS = 1;
/** Walkers keep this far from each other, edging to their right to pass someone in the way, and stray at most `STRAY` off their path. */
const ROOM = 1.1, STRAY = .8;
/** The fastest someone edges aside, in metres a second. */
const EDGE = .4;
/** How far into the doorway someone walks while they fade out of sight, or out of it as they appear. */
const DOORWAY = 1.2;
/** Seconds to turn to a spot, to sit down and to stand up again; and to fade where there is no doorway to walk through. */
const TURN = .4, SIT = .7, RISE = .55, FADE = .6;
/** Stride phase (radians) per metre walked at scale 1, matched to the figure's leg swing so feet stay planted. */
const STRIDE_RATE = 4.1;
/** Uniform in [0, 1) from an integer, for repeatable choices. */
const hash = (n: number) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/** Something done over a few seconds: walking through a door, onto a seat, sitting down. `apply` is given 0 to 1. */
interface Step { readonly time: number; apply(k: number): void; done?(): void }
const ease = (k: number) => k * k * (3 - 2 * k);

interface Person {
  readonly id: number; readonly home: number; readonly look: number; readonly scale: number; readonly speed: number;
  out: Walker | null;
  /** Seconds until they next go out, while at home. */
  wait: number;
  path: PlanPoint[]; leg: number;
  /** Where they are along the path, and how far they have edged aside from it. */
  line: PlanPoint; aside: PlanPoint;
  /** Where they are going, and what happens there. */
  plan: { spot: number | null; stay: number; strolls: number } | null;
  staying: number;
  /** What they are in the middle of, begun in turn; `at` is the seconds into the first. */
  steps: (() => Step)[]; step: Step | null; at: number;
}

/**
 * Everyone who lives in the city's houses. Up to eight live in each; a few at a time go out to a stall, a bench or a café,
 * or for a stroll past other houses, and then walk home and go in. `random` is the source of every choice.
 */
export function createTownsfolk(grid: WalkGrid, homes: readonly Home[], spots: readonly Spot[], random: () => number = Math.random) {
  const doors = homes.map(h => grid.nearest(h.x, h.z, 3));
  const approaches = spots.map(s => grid.nearest(s.approach[0], s.approach[1], 2.5));
  const taken = new Uint8Array(spots.length);
  const people: Person[] = [];
  homes.forEach((_, home) => {
    if (!doors[home]) return;
    const count = 2 + Math.floor(hash(home * 31 + 7) * 7);
    for (let k = 0; k < count; k++) {
      const id = people.length;
      people.push({ id, home, look: hash(id * 3 + 1) < .5 ? 0 : 1, scale: .9 + hash(id * 5 + 2) * .16, speed: 1.05 + hash(id * 7 + 3) * .45, out: null, wait: random() * 600, path: [], leg: 0, line: [0, 0], aside: [0, 0], plan: null, staying: 0, steps: [], step: null, at: 0 });
    }
  });
  let outside = 0;
  const walkers = new Set<Walker>();

  const heightAt = (x: number, z: number, fallback: number) => grid.heightAt(x, z) ?? fallback;
  const pickSpot = () => {
    for (let tries = 0; tries < 6; tries++) {
      const i = Math.floor(random() * spots.length);
      if (approaches[i] && taken[i] < SPOT_SLOTS) return i;
    }
    return null;
  };
  /**
   * Which way to edge to keep `ROOM` from everyone else out in the street: away from anyone too close, more the closer
   * they are, and to the right of someone ahead, so that two meeting head on both pass on their right.
   */
  const room = (w: Walker): PlanPoint => {
    let x = 0, z = 0;
    const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw);
    for (const o of walkers) {
      if (o === w || o.fade < .5) continue;
      const dx = w.x - o.x, dz = w.z - o.z, d = Math.hypot(dx, dz);
      if (d >= ROOM) continue;
      const push = 1.6 * (1 - d / ROOM);
      if (d > 1e-3) { x += dx / d * push; z += dz / d * push; }
      // Ahead of us (or right on top): step right, which is +X when facing +Z.
      if (-dx * fx - dz * fz >= 0) { x += fz * push; z -= fx * push; }
    }
    return [x, z];
  };
  /** Whether a step from where a walker is to (x, z) stays on ground they can walk to. */
  const onWay = (w: Walker, x: number, z: number) => { const h = grid.heightAt(x, z); return h !== null && Math.abs(h - w.y) <= .6; };
  /** Sets off towards the next place on the plan; false if there is no way there. */
  const head = (p: Person, to: PlanPoint) => {
    const w = p.out!, path = grid.path([w.x, w.z], to);
    if (!path || path.length < 2) return false;
    p.path = path; p.leg = 1; p.line = [w.x, w.z]; p.aside = [0, 0]; w.pose = 'walk';
    return true;
  };
  /** Walks straight to a point (onto a seat, through a door), fading from `fade[0]` to `fade[1]` on the way. */
  const glide = (p: Person, to: PlanPoint, y?: number, fade?: readonly [number, number]) => (): Step => {
    const w = p.out!, x0 = w.x, z0 = w.z, y0 = w.y, y1 = y ?? y0, d = Math.hypot(to[0] - x0, to[1] - z0);
    if (d > 1e-3) w.yaw = Math.atan2(to[0] - x0, to[1] - z0);
    w.pose = 'walk'; w.seat = 0;
    return { time: Math.max(fade ? FADE : .2, d / p.speed), apply(k) {
      w.x = x0 + (to[0] - x0) * k; w.z = z0 + (to[1] - z0) * k; w.y = y0 + (y1 - y0) * k;
      if (fade) w.fade = fade[0] + (fade[1] - fade[0]) * k;
    } };
  };
  /** Turns on the spot to face `yaw`. */
  const turn = (p: Person, yaw: number) => (): Step => {
    const w = p.out!, from = w.yaw, by = Math.atan2(Math.sin(yaw - from), Math.cos(yaw - from));
    w.pose = 'stand';
    return { time: TURN * Math.min(1, Math.abs(by) / 1.2 + .3), apply(k) { w.yaw = from + by * ease(k); } };
  };
  /** Lowers onto a seat `lift` above the floor, or rises off it. */
  const seat = (p: Person, down: boolean, lift: number) => (): Step => {
    const w = p.out!, floor = w.y - (down ? 0 : lift);
    w.pose = 'sit';
    return { time: down ? SIT : RISE, apply(k) { const e = ease(down ? k : 1 - k); w.seat = e; w.y = floor + lift * e; }, done() { if (!down) { w.pose = 'stand'; w.seat = 0; } } };
  };
  /** Fades in or out where they stand, with no door to walk through. */
  const fadeHere = (p: Person, from: number, to: number) => (): Step => {
    const w = p.out!;
    return { time: FADE, apply(k) { w.fade = from + (to - from) * k; } };
  };
  /** Queues steps; the last one's `done` is followed by `then`. */
  const run = (p: Person, steps: (() => Step)[], then?: () => void) => {
    if (then) steps.push(() => ({ time: 0, apply() {}, done: then }));
    p.steps.push(...steps);
  };
  /**
   * Just inside a house's door; null where the way in is not known, or where the door is not at the street's height
   * (a house on a terrace over the street), so that they would walk into the terrace wall.
   */
  const doorway = (home: number): PlanPoint | null => {
    const { x, z, yaw, y } = homes[home], door = doors[home]!;
    if (yaw === undefined || y === undefined || Math.abs(heightAt(door[0], door[1], y) - y) > .5) return null;
    // The front step stands 0.9 m out from the front; the door is a little way back from that.
    return [x - Math.sin(yaw) * (DOORWAY + .9), z - Math.cos(yaw) * (DOORWAY + .9)];
  };

  const goHome = (p: Person) => {
    if (p.plan?.spot !== null && p.plan?.spot !== undefined) taken[p.plan.spot]--;
    p.plan = null;
    if (!head(p, doors[p.home]!)) goIn(p);
  };
  /** Goes indoors: through the door if they are at it, fading as they pass into its shadow; otherwise they fade where they are. */
  const goIn = (p: Person) => {
    p.path = []; p.plan = null;
    const w = p.out!, door = doors[p.home]!, inside = doorway(p.home);
    const atDoor = inside && Math.hypot(w.x - door[0], w.z - door[1]) < .6;
    run(p, atDoor ? [glide(p, [homes[p.home].x, homes[p.home].z]), glide(p, inside, undefined, [w.fade, 0])] : [fadeHere(p, w.fade, 0)], () => {
      walkers.delete(w);
      p.out = null; outside--;
      p.wait = 120 + random() * 900;
    });
  };
  /** Chooses and starts the next thing to do, once out: a spot, or another house to walk past. */
  const next = (p: Person) => {
    const plan = p.plan!;
    if (plan.spot !== null && p.staying === 0) {
      const to = approaches[plan.spot]!;
      if (head(p, to)) return;
      taken[plan.spot]--; plan.spot = null;
    }
    if (plan.strolls > 0) {
      plan.strolls--;
      const other = doors[Math.floor(random() * doors.length)];
      if (other && head(p, other)) return;
    }
    goHome(p);
  };
  /** Comes out of the door, appearing as they leave its shadow, and sets off. */
  const goOut = (p: Person) => {
    const door = doors[p.home]!, inside = doorway(p.home), [x, z] = inside ?? door, y = heightAt(door[0], door[1], 0);
    const w: Walker = { id: p.id, look: p.look, scale: p.scale, x, z, y, yaw: homes[p.home].yaw ?? 0, pose: 'stand', stride: 0, fade: 0, seat: 0 };
    p.out = w; walkers.add(w); outside++;
    const spot = random() < .65 ? pickSpot() : null;
    if (spot !== null) taken[spot]++;
    p.plan = { spot, stay: 20 + random() * 70, strolls: spot === null ? 1 + Math.floor(random() * 2) : 0 };
    p.staying = 0;
    const step: PlanPoint = [homes[p.home].x, homes[p.home].z];
    run(p, inside ? [glide(p, step, y, [0, 1]), glide(p, door)] : [fadeHere(p, 0, 1)], () => next(p));
  };
  /** Arrives at a spot: steps onto it, turns round, sits if it is a seat, and stays. */
  const settle = (p: Person) => {
    const s = spots[p.plan!.spot!], w = p.out!, stay = p.plan!.stay;
    p.path = []; p.staying = -1;
    run(p, [glide(p, [s.x, s.z]), turn(p, s.yaw), ...s.kind === 'seat' ? [seat(p, true, s.lift)] : []], () => { w.pose = s.kind === 'seat' ? 'sit' : 'stand'; p.staying = stay; });
  };
  /** Gets up, steps back to where the walk ended, and heads home. */
  const leave = (p: Person) => {
    const s = spots[p.plan!.spot!], [x, z] = approaches[p.plan!.spot!]!;
    p.staying = -1;
    run(p, [...s.kind === 'seat' ? [seat(p, false, s.lift)] : [], glide(p, [x, z], heightAt(x, z, p.out!.y))], () => goHome(p));
  };

  function update(dt: number): void {
    for (const p of people) {
      if (!p.out) {
        p.wait -= dt;
        if (p.wait <= 0) { if (outside < MAX_OUT) goOut(p); else p.wait = 30 + random() * 60; }
        continue;
      }
      const w = p.out;
      if (p.step || p.steps.length) {
        // A step's `done` may start the next thing: a walk, more steps, or going in.
        let left = dt;
        while (p.out && left >= 0) {
          if (!p.step) { const begin = p.steps.shift(); if (!begin) break; p.step = begin(); p.at = 0; }
          const step = p.step, used = Math.min(left, step.time - p.at);
          p.at += used; left -= used;
          step.apply(step.time > 0 ? Math.min(1, p.at / step.time) : 1);
          if (w.pose === 'walk') w.stride += p.speed * used * STRIDE_RATE / p.scale;
          if (p.at < step.time) break;
          p.step = null; step.done?.();
          if (left === 0 && !p.steps.length) break;
        }
        continue;
      }
      if (p.staying > 0) {
        p.staying -= dt;
        if (p.staying <= 0) leave(p);
        continue;
      }
      if (!p.path.length) { goIn(p); continue; }
      // Along the path, then edged aside from it to make room for others, as far as the ground allows.
      let step = p.speed * dt, [lx, lz] = p.line;
      while (step > 0 && p.leg < p.path.length) {
        const [tx, tz] = p.path[p.leg], dx = tx - lx, dz = tz - lz, d = Math.hypot(dx, dz);
        if (d > 1e-4) w.yaw = Math.atan2(dx, dz);
        if (d <= step) { lx = tx; lz = tz; step -= d; p.leg++; } else { lx += dx / d * step; lz += dz / d * step; step = 0; }
      }
      p.line = [lx, lz];
      const [ax, az] = room(w), keep = Math.max(0, 1 - dt * 1.2);
      let [ox, oz] = p.aside;
      const [bx, bz] = p.aside;
      ox = ox * keep + ax * dt; oz = oz * keep + az * dt;
      // A sidestep, not a lurch: at most EDGE metres a second.
      const moved = Math.hypot(ox - bx, oz - bz), most = EDGE * dt;
      if (moved > most) { ox = bx + (ox - bx) * most / moved; oz = bz + (oz - bz) * most / moved; }
      // Back on the path by the end of it, to come to the door or the stall where they meant to.
      const [ex, ez] = p.path[p.path.length - 1], most2 = Math.min(STRAY, Math.hypot(ex - lx, ez - lz) * .5 + .1), o = Math.hypot(ox, oz);
      if (o > most2) { ox *= most2 / o; oz *= most2 / o; }
      for (let tries = 0; tries < 3 && !onWay(w, lx + ox, lz + oz); tries++) { ox *= .5; oz *= .5; }
      if (!onWay(w, lx + ox, lz + oz)) ox = oz = 0;
      p.aside = [ox, oz]; w.x = lx + ox; w.z = lz + oz;
      // Steps per metre: a shorter person steps more often to keep a planted foot from sliding.
      w.stride += p.speed * dt * STRIDE_RATE / p.scale;
      const ground = heightAt(w.x, w.z, w.y);
      w.y += (ground - w.y) * Math.min(1, dt * 12);
      if (p.leg >= p.path.length) {
        const plan = p.plan;
        if (plan?.spot !== null && plan?.spot !== undefined && p.staying === 0) settle(p);
        else if (plan) { p.staying = 0; next(p); }
        else goIn(p);
      }
    }
  }
  /** Sends some people out at the start and runs them on, so that the city is not empty on arrival. */
  function warm(seconds: number): void {
    for (const p of people) p.wait *= .35;
    for (let t = 0; t < seconds; t += .25) update(.25);
  }
  return { people: people.length, walkers: walkers as ReadonlySet<Walker>, update, warm, outside: () => outside };
}
