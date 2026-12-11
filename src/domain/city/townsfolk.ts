import type { PlanPoint } from './cityPlan';
import type { WalkGrid } from './cityWalks';

/** A house's front step, facing the street. */
export interface Home { readonly x: number; readonly z: number }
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
}

const MAX_OUT = 64, SEAT_SLOTS = 1, STALL_SLOTS = 2;
/** Stride phase (radians) per metre walked at scale 1, matched to the figure's leg swing so feet stay planted. */
const STRIDE_RATE = 4.1;
/** Uniform in [0, 1) from an integer, for repeatable choices. */
const hash = (n: number) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

interface Person {
  readonly id: number; readonly home: number; readonly look: number; readonly scale: number; readonly speed: number;
  out: Walker | null;
  /** Seconds until they next go out, while at home. */
  wait: number;
  path: PlanPoint[]; leg: number;
  /** Where they are going, and what happens there. */
  plan: { spot: number | null; stay: number; strolls: number } | null;
  staying: number;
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
      people.push({ id, home, look: hash(id * 3 + 1) < .5 ? 0 : 1, scale: .9 + hash(id * 5 + 2) * .16, speed: 1.05 + hash(id * 7 + 3) * .45, out: null, wait: random() * 600, path: [], leg: 0, plan: null, staying: 0 });
    }
  });
  let outside = 0;
  const walkers = new Set<Walker>();

  const heightAt = (x: number, z: number, fallback: number) => grid.heightAt(x, z) ?? fallback;
  const pickSpot = () => {
    for (let tries = 0; tries < 6; tries++) {
      const i = Math.floor(random() * spots.length);
      if (approaches[i] && taken[i] < (spots[i].kind === 'seat' ? SEAT_SLOTS : STALL_SLOTS)) return i;
    }
    return null;
  };
  /** Sets off towards the next place on the plan; false if there is no way there. */
  const head = (p: Person, to: PlanPoint) => {
    const w = p.out!, path = grid.path([w.x, w.z], to);
    if (!path || path.length < 2) return false;
    p.path = path; p.leg = 1; w.pose = 'walk';
    return true;
  };
  const goHome = (p: Person) => {
    if (p.plan?.spot !== null && p.plan?.spot !== undefined) taken[p.plan.spot]--;
    p.plan = null;
    if (!head(p, doors[p.home]!)) goIn(p);
  };
  const goIn = (p: Person) => {
    if (p.out) walkers.delete(p.out);
    p.out = null; outside--; p.path = []; p.plan = null;
    p.wait = 120 + random() * 900;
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
  const goOut = (p: Person) => {
    const [x, z] = doors[p.home]!;
    const w: Walker = { id: p.id, look: p.look, scale: p.scale, x, z, y: heightAt(x, z, 0), yaw: 0, pose: 'stand', stride: 0 };
    p.out = w; walkers.add(w); outside++;
    const spot = random() < .65 ? pickSpot() : null;
    if (spot !== null) taken[spot]++;
    p.plan = { spot, stay: 20 + random() * 70, strolls: spot === null ? 1 + Math.floor(random() * 2) : 0 };
    p.staying = 0;
    next(p);
  };
  /** Arrives at a spot: steps onto it and stays. */
  const settle = (p: Person) => {
    const s = spots[p.plan!.spot!], w = p.out!;
    w.x = s.x; w.z = s.z; w.y = heightAt(p.path[p.path.length - 1][0], p.path[p.path.length - 1][1], w.y) + s.lift; w.yaw = s.yaw;
    w.pose = s.kind === 'seat' ? 'sit' : 'stand'; p.staying = p.plan!.stay; p.path = [];
  };

  function update(dt: number): void {
    for (const p of people) {
      if (!p.out) {
        p.wait -= dt;
        if (p.wait <= 0) { if (outside < MAX_OUT) goOut(p); else p.wait = 30 + random() * 60; }
        continue;
      }
      const w = p.out;
      if (p.staying > 0) {
        p.staying -= dt;
        if (p.staying <= 0) {
          // Back off the seat to where the walk ended, then home.
          const [x, z] = approaches[p.plan!.spot!]!;
          w.x = x; w.z = z; w.y = heightAt(x, z, w.y); p.staying = -1;
          goHome(p);
        }
        continue;
      }
      if (!p.path.length) { goIn(p); continue; }
      let step = p.speed * dt;
      while (step > 0 && p.leg < p.path.length) {
        const [tx, tz] = p.path[p.leg], dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
        if (d > 1e-4) w.yaw = Math.atan2(dx, dz);
        if (d <= step) { w.x = tx; w.z = tz; step -= d; p.leg++; } else { w.x += dx / d * step; w.z += dz / d * step; step = 0; }
      }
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
