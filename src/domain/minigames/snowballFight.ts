import { clamp, gradeOf, rng, type MinigameResult } from './minigame';

/**
 * 打雪仗: the town's children hide behind five snow walls and pop up to throw. Aim and throw back; when one winds
 * up at you, duck behind your own wall (or step away from where you stood) until it has flown. Three hits and
 * you are out; otherwise a minute.
 *
 * Yard units are metres: `x` runs across the yard, positive to the knight's right; `d` runs forward from where
 * the knight stands (0) towards the children's walls; `h` is height above the snow. Snowballs fly real arcs
 * under gravity: one is aimed at a point and reaches it in a time set by its speed, and whatever is there then
 * is what it hits.
 */
export const SNOW = {
  seconds: 60, lives: 3, gravity: 9.8,
  /** The children's walls, two near and three far; each child stands `behind` its wall. */
  walls: [{ x: -3.2, d: 8 }, { x: 3.2, d: 8 }, { x: -5, d: 12 }, { x: 0, d: 12 }, { x: 5, d: 12 }] as const,
  wallHalf: 1.1, wallHeight: .85, behind: .6,
  /** The knight's own wall, how far it may shuffle, and how fast it follows the aim across. */
  ownWall: { d: 1.2, height: 1, half: 2.4 }, shuffle: 1.8, shuffleFollow: .3, shuffleSpeed: 2.4,
  /** The aim: across the yard, and between the near and far children's lines. */
  aimSpeed: 7, aimDepthSpeed: 5, aimHalf: 6.5,
  /** Your throw: from the hand, at this speed over the ground, to chest height; a hit lands within `hitRadius`. */
  hand: { d: .3, h: 1.6 }, throwSpeed: 15, chest: 1, hitRadius: .75, cooldown: .35,
  /** Theirs: from a raised hand, slower, at the knight's chest where it stood when they threw. */
  kidHand: 1.35, kidSpeed: 11, knightChest: 1.25, knightRadius: .55, aimError: .3,
  /** A child's life: rising, up for a while, maybe winding up to throw, sinking back. */
  rise: .25, up: [1.3, 2.3] as const, spawn: [.5, 1.1] as const, windUp: .9, afterThrow: .3, throwChance: .38, hitShow: .8,
  stun: .9, flash: .8,
} as const;

export interface SnowInput {
  /** -1..1: the aim across (right positive) and forward (towards the far walls). */
  readonly x: number; readonly y: number;
  readonly throw: boolean; readonly duck: boolean;
}
export interface Kid {
  readonly wall: number; age: number; stay: number;
  /** When (in its age) it starts winding up to throw, if it means to; whether it has thrown. */
  windAt: number | null; thrown: boolean;
  /** Seconds since it was hit, while it reacts. */
  hit: number | null;
}
export interface Snowball {
  x: number; d: number; h: number; vx: number; vd: number; vh: number;
  /** Seconds to its target, when what is there is hit or not; negative once that is settled. */
  t: number;
  /** Where it was aimed, for a child's throw: the knight's spot when it threw. */
  readonly target: { readonly x: number; readonly d: number };
}
export type SnowEvent = 'throw' | 'hit' | 'miss' | 'windup' | 'kid-throw' | 'ouch' | 'dodge' | 'thud';
/** Where a snowball burst this step, for a puff of snow: on a child, the knight, a wall or the ground. */
export interface SnowImpact { readonly x: number; readonly d: number; readonly h: number; readonly on: 'kid' | 'knight' | 'snow' }
export interface SnowState {
  time: number; lives: number; over: boolean;
  knight: { x: number; vx: number; ducking: boolean; stunned: number; cooldown: number; throwing: number | null };
  aim: { x: number; d: number };
  kids: Kid[]; yours: Snowball[]; theirs: Snowball[]; nextKid: number;
  score: number; hits: number; combo: number; best: number; thrown: number; dodged: number;
  /** A short line for the HUD, and how long it stays. */
  flash: { text: string; t: number } | null;
  events: SnowEvent[]; impacts: SnowImpact[];
  random: () => number;
}

/** Where a child stands, behind its wall. */
export const kidSpot = (kid: Kid) => ({ x: SNOW.walls[kid.wall].x, d: SNOW.walls[kid.wall].d + SNOW.behind });
/** How far up a child is, 0 (hidden) to 1 (standing). */
export function kidHeight(kid: Kid): number {
  if (kid.hit !== null) return Math.max(0, 1 - kid.hit / SNOW.hitShow);
  const { age, stay } = kid, r = SNOW.rise;
  return age < r ? age / r : age < r + stay ? 1 : Math.max(0, 1 - (age - r - stay) / r);
}
/** Whether a snowball arriving now would hit it: up at least halfway, and not already hit. */
export const exposed = (kid: Kid) => kid.hit === null && kidHeight(kid) >= .5;
/** Whether it has its arm raised to throw. */
export const windingUp = (kid: Kid) => kid.hit === null && kid.windAt !== null && !kid.thrown && kid.age >= kid.windAt;
/** Seconds it will still be up enough to hit. */
export const upFor = (kid: Kid) => (kid.hit !== null ? 0 : SNOW.rise * 1.5 + kid.stay - kid.age);

/** A ball from (x, d, h) that comes to (tx, td, th) after flying over the ground at `speed`. */
export function lob(x: number, d: number, h: number, tx: number, td: number, th: number, speed: number, target = { x: tx, d: td }): Snowball {
  const t = Math.max(.2, Math.hypot(tx - x, td - d) / speed);
  return { x, d, h, vx: (tx - x) / t, vd: (td - d) / t, vh: (th - h + SNOW.gravity * t * t / 2) / t, t, target };
}

export function createSnowball(seed: number): SnowState {
  return {
    time: SNOW.seconds, lives: SNOW.lives, over: false,
    knight: { x: 0, vx: 0, ducking: false, stunned: 0, cooldown: 0, throwing: null },
    aim: { x: 0, d: SNOW.walls[3].d + SNOW.behind },
    kids: [], yours: [], theirs: [], nextKid: 1, score: 0, hits: 0, combo: 0, best: 0, thrown: 0, dodged: 0, flash: null,
    events: [], impacts: [], random: rng(seed),
  };
}

const say = (s: SnowState, text: string, t: number = SNOW.flash) => { s.flash = { text, t }; };
/** Moves a ball on; true once it is down in the snow, or has buried itself in a wall. */
function fly(ball: Snowball, dt: number): boolean {
  ball.x += ball.vx * dt; ball.d += ball.vd * dt; ball.h += ball.vh * dt - SNOW.gravity * dt * dt / 2; ball.vh -= SNOW.gravity * dt; ball.t -= dt;
  if (ball.h <= 0) return true;
  return ball.h < SNOW.wallHeight && SNOW.walls.some(w => Math.abs(ball.x - w.x) <= SNOW.wallHalf && Math.abs(ball.d - w.d) <= .35);
}

export function stepSnowball(s: SnowState, input: SnowInput, dt: number): SnowState {
  s.events = []; s.impacts = [];
  const k = s.knight;
  // Before the check for the end, so a throw still going at the end is finished under the result.
  if (k.throwing !== null && (k.throwing += dt) >= .5) k.throwing = null;
  if (s.over) return s;
  s.time = Math.max(0, s.time - dt);
  if (s.flash && (s.flash.t -= dt) <= 0) s.flash = null;
  k.stunned = Math.max(0, k.stunned - dt); k.cooldown = Math.max(0, k.cooldown - dt);
  k.ducking = input.duck && k.stunned === 0;
  // The stick moves the aim; the knight drifts after it a little, so sweeping the aim also steps it aside.
  s.aim.x = clamp(s.aim.x + clamp(input.x, -1, 1) * SNOW.aimSpeed * dt, -SNOW.aimHalf, SNOW.aimHalf);
  s.aim.d = clamp(s.aim.d + clamp(input.y, -1, 1) * SNOW.aimDepthSpeed * dt, SNOW.walls[0].d + SNOW.behind, SNOW.walls[2].d + SNOW.behind);
  const want = clamp(s.aim.x * SNOW.shuffleFollow, -SNOW.shuffle, SNOW.shuffle), step = clamp(want - k.x, -SNOW.shuffleSpeed * dt, SNOW.shuffleSpeed * dt);
  k.x += step; k.vx = step / dt;
  if (input.throw && !k.ducking && k.stunned === 0 && k.cooldown === 0) {
    s.yours.push(lob(k.x + .25, SNOW.hand.d, SNOW.hand.h, s.aim.x, s.aim.d, SNOW.chest, SNOW.throwSpeed));
    k.cooldown = SNOW.cooldown; k.throwing = 0; s.thrown++; s.events.push('throw');
  }
  // Yours: on arrival, a child up within reach of the spot is hit; otherwise it flies on into the snow.
  s.yours = s.yours.filter(ball => {
    const arriving = ball.t > 0 && ball.t <= dt, down = fly(ball, dt);
    if (arriving) {
      const kid = s.kids.find(c => exposed(c) && Math.hypot(kidSpot(c).x - ball.target.x, kidSpot(c).d - ball.target.d) <= SNOW.hitRadius);
      if (kid) {
        kid.hit = 0; s.hits++; s.combo++; s.best = Math.max(s.best, s.combo); s.score += 100 + Math.min(s.combo - 1, 10) * 20;
        s.events.push('hit'); say(s, s.combo >= 2 ? `連擊 ×${s.combo}` : '命中！');
        const at = kidSpot(kid); s.impacts.push({ x: at.x, d: at.d, h: 1.05, on: 'kid' });
        return false;
      }
      s.combo = 0; s.events.push('miss');
    }
    if (down) { s.impacts.push({ x: ball.x, d: ball.d, h: Math.max(0, ball.h), on: 'snow' }); s.events.push('thud'); return false; }
    return true;
  });
  // Children pop up at free walls; some wind up to throw, more as the minute runs on.
  s.nextKid -= dt;
  if (s.nextKid <= 0 && s.time > 1.5) {
    const free = SNOW.walls.map((_, i) => i).filter(i => !s.kids.some(c => c.wall === i));
    if (free.length) {
      const wall = free[Math.floor(s.random() * free.length)], late = (SNOW.seconds - s.time) / SNOW.seconds;
      const stay = SNOW.up[0] + s.random() * (SNOW.up[1] - SNOW.up[0]);
      const windAt = s.random() < SNOW.throwChance + late * .25 ? SNOW.rise + .1 + s.random() * .4 : null;
      s.kids.push({ wall, age: 0, stay: windAt === null ? stay : Math.max(stay, windAt + SNOW.windUp + SNOW.afterThrow - SNOW.rise), windAt, thrown: false, hit: null });
    }
    s.nextKid = (SNOW.spawn[0] + s.random() * (SNOW.spawn[1] - SNOW.spawn[0])) * (1 - (SNOW.seconds - s.time) / SNOW.seconds * .35);
  }
  for (const kid of s.kids) {
    if (kid.hit !== null) { kid.hit += dt; continue; }
    const was = kid.age; kid.age += dt;
    if (kid.windAt === null || kid.thrown) continue;
    if (was < kid.windAt && kid.age >= kid.windAt) s.events.push('windup');
    if (kid.age >= kid.windAt + SNOW.windUp) {
      // At the knight's chest where it stands now, a little off.
      kid.thrown = true;
      const at = kidSpot(kid), tx = k.x + (s.random() - .5) * 2 * SNOW.aimError;
      s.theirs.push(lob(at.x - .2, at.d - .2, SNOW.kidHand, tx, 0, SNOW.knightChest, SNOW.kidSpeed));
      s.events.push('kid-throw');
    }
  }
  s.kids = s.kids.filter(c => (c.hit !== null ? c.hit < SNOW.hitShow : c.age < SNOW.rise * 2 + c.stay));
  // Theirs: on reaching where the knight stood, it hits the knight if still there and standing; else flies over.
  s.theirs = s.theirs.filter(ball => {
    const arriving = ball.t > 0 && ball.t <= dt, down = fly(ball, dt);
    if (arriving) {
      if (!k.ducking && k.stunned === 0 && Math.abs(k.x - ball.target.x) <= SNOW.knightRadius) {
        s.lives--; k.stunned = SNOW.stun; k.throwing = null; s.combo = 0;
        s.events.push('ouch'); say(s, '被打中！', 1);
        s.impacts.push({ x: k.x, d: 0, h: SNOW.knightChest + .2, on: 'knight' });
        return false;
      }
      if (k.stunned === 0) s.dodged++;
      s.events.push('dodge');
    }
    if (down || ball.d < -8) { if (down) s.impacts.push({ x: ball.x, d: ball.d, h: Math.max(0, ball.h), on: 'snow' }); return false; }
    return true;
  });
  if (s.time <= 0 || s.lives <= 0) { s.over = true; say(s, s.lives > 0 ? '時間到' : '被打中三次', 99); }
  return s;
}

export function snowballHud(s: SnowState): { score: string; status: string; call?: string } {
  return { score: `${s.score}`, status: s.over ? (s.lives > 0 ? '時間到' : '被打中三次') : `剩 ${Math.ceil(s.time)} 秒　${'❄'.repeat(s.lives)}`, call: s.flash?.text };
}

export function snowballResult(s: SnowState): MinigameResult | null {
  if (!s.over) return null;
  const score = s.score + (s.lives > 0 ? s.lives * 200 : 0);
  return { score, grade: gradeOf(score, 6500, 4500, 2200), line: `命中 ${s.hits} 次（投出 ${s.thrown} 球），最高連擊 ${s.best}${s.lives > 0 ? `，剩 ${s.lives} 條命` : '，被打中三次'}` };
}
