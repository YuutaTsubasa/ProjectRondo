import { clamp, gradeOf, rng, type MinigameResult } from './minigame';

/**
 * 妖精網球: singles on a grass court in 妖精村's square, the knight against a fairy, first to five points.
 *
 * Court units are metres: `a` runs along the court from the knight's baseline (0) to the fairy's (LENGTH), the
 * net at the middle; `l` runs across it, positive to the knight's right; `h` is height. The ball flies under
 * gravity and bounces. A shot must first land in the other half, inside the lines; a ball that bounces twice on
 * one side, or flies off past a player after its bounce, is that side's point.
 */
export const TENNIS = {
  length: 18, halfWidth: 4, net: 9, netHeight: 1, target: 5, gravity: 9.8, restitution: .62, skid: .85,
  /** The knight's run, its swing's window and reach: the ball within this of its middle, and no higher. */
  speed: 6.2, swing: .5, window: .24, reach: 1.6, reachHeight: 2.6,
  /** Where each player may stand: behind its baseline a little, and to the net. */
  bounds: { back: 3.2, side: 5.6 },
  /** Shot speed over the ground, rising with each shot in a rally. */
  shot: 11, shotGain: .45, shotMax: 17,
  fairySpeed: 4.8, fairyGain: .22, fairyHover: .7, serveWait: 1.2, autoServe: 4,
} as const;

export interface TennisInput {
  /** -1..1: right across the court, and forward towards the net. */
  readonly x: number; readonly y: number;
  readonly swing: boolean;
}
export type TennisPhase = 'serve' | 'rally' | 'point' | 'over';
export type TennisEvent = 'hit' | 'fairy-hit' | 'bounce' | 'point' | 'lost' | 'net';
export interface TennisPlayer { a: number; l: number; va: number; vl: number; swing: number | null }
export interface TennisState {
  phase: TennisPhase; timer: number;
  you: TennisPlayer; fairy: TennisPlayer;
  ball: { a: number; l: number; h: number; va: number; vl: number; vh: number };
  /** Who struck last (0 you, 1 the fairy), and bounces since on each side. */
  lastHit: 0 | 1; bounces: number; landed: boolean;
  /** Where the fairy means to meet the ball. */
  plan: { a: number; l: number } | null;
  score: [number, number]; server: 0 | 1; rally: number; longest: number; lastPoint: 0 | 1 | null;
  /** What happened this step, for sound. */
  events: TennisEvent[];
  random: () => number;
}

const sideOf = (a: number): 0 | 1 => (a < TENNIS.net ? 0 : 1);

function resetPositions(s: TennisState): void {
  s.you = { a: -.6, l: s.server === 0 ? 1.2 : -1.2, va: 0, vl: 0, swing: null };
  s.fairy = { a: TENNIS.length + .6, l: s.server === 1 ? -1.2 : 1.2, va: 0, vl: 0, swing: null };
  const holder = s.server === 0 ? s.you : s.fairy;
  s.ball = { a: holder.a + (s.server === 0 ? .4 : -.4), l: holder.l + .5, h: 1.1, va: 0, vl: 0, vh: 0 };
  s.plan = null; s.bounces = 0; s.landed = false;
}
function serve(s: TennisState): void { s.phase = 'serve'; s.timer = 0; s.rally = 0; resetPositions(s); }

/**
 * Sends the ball from where it is to land at (a, l) over `ground` m/s; the arc is found from gravity, and raised
 * if it would not clear the net.
 */
export function strike(s: TennisState, by: 0 | 1, a: number, l: number, ground: number): void {
  const b = s.ball, da = a - b.a, dl = l - b.l, distance = Math.hypot(da, dl);
  let t = Math.max(.35, distance / ground);
  const vhFor = (time: number) => TENNIS.gravity * time / 2 - b.h / time;
  // Clear the net with room: the height where the ball crosses it.
  for (let i = 0; i < 8; i++) {
    const cross = (TENNIS.net - b.a) / da;
    if (!(cross > 0 && cross < 1)) break;
    const tc = cross * t, height = b.h + vhFor(t) * tc - TENNIS.gravity * tc * tc / 2;
    if (height > TENNIS.netHeight + .35) break;
    t *= 1.12;
  }
  b.va = da / t; b.vl = dl / t; b.vh = vhFor(t);
  s.lastHit = by; s.bounces = 0; s.landed = false; s.plan = null;
  s.rally++; s.longest = Math.max(s.longest, s.rally);
  s.events.push(by === 0 ? 'hit' : 'fairy-hit');
}

function point(s: TennisState, to: 0 | 1): void {
  s.score[to]++; s.lastPoint = to; s.server = to;
  s.events.push(to === 0 ? 'point' : 'lost');
  s.phase = s.score[to] >= TENNIS.target ? 'over' : 'point'; s.timer = 1.6;
}

/** Where a ball now flying will first come down, and when. */
export function landing(s: TennisState): { a: number; l: number; t: number } {
  const b = s.ball, g = TENNIS.gravity, t = (b.vh + Math.sqrt(b.vh * b.vh + 2 * g * Math.max(0, b.h))) / g;
  return { a: b.a + b.va * t, l: b.l + b.vl * t, t };
}

function move(p: TennisPlayer, side: 0 | 1, wantA: number, wantL: number, speed: number, dt: number): void {
  const da = wantA - p.a, dl = wantL - p.l, d = Math.hypot(da, dl), step = Math.min(d, speed * dt);
  p.va = d > 1e-3 ? da / d * speed : 0; p.vl = d > 1e-3 ? dl / d * speed : 0;
  if (d > 1e-3) { p.a += da / d * step; p.l += dl / d * step; } else { p.va = 0; p.vl = 0; }
  clampPlayer(p, side);
}
function clampPlayer(p: TennisPlayer, side: 0 | 1): void {
  p.a = side === 0 ? clamp(p.a, -TENNIS.bounds.back, TENNIS.net - .6) : clamp(p.a, TENNIS.net + .6, TENNIS.length + TENNIS.bounds.back);
  p.l = clamp(p.l, -TENNIS.bounds.side, TENNIS.bounds.side);
}
const inReach = (p: TennisPlayer, s: TennisState) => Math.hypot(s.ball.a - p.a, s.ball.l - p.l) <= TENNIS.reach && s.ball.h <= TENNIS.reachHeight;

function fairyThink(s: TennisState, dt: number): void {
  const f = s.fairy, b = s.ball, lead = s.score[1] - s.score[0];
  const speed = TENNIS.fairySpeed + TENNIS.fairyGain * (s.score[0] + s.score[1]) - Math.max(0, lead) * .35;
  if (s.lastHit === 0 && b.va > 0) {
    // Meet the ball after its bounce, about where it will be a moment later; now and then she misjudges.
    if (!s.plan) {
      const land = landing(s), after = .32;
      const miss = s.random() < .1 + Math.max(0, lead) * .05 ? (s.random() < .5 ? -1 : 1) * 1.8 : 0;
      s.plan = { a: clamp(land.a + b.va * after * TENNIS.skid, TENNIS.net + .8, TENNIS.length + TENNIS.bounds.back), l: land.l + b.vl * after * TENNIS.skid + miss };
    }
    move(f, 1, s.plan.a, s.plan.l, speed, dt);
    const fresh = s.landed ? s.bounces === 1 : true;
    if (fresh && inReach(f, s) && (s.landed || b.a > TENNIS.net + 3)) {
      // Away from the knight, deep or short.
      const l = clamp((s.you.l > 0 ? -1 : 1) * (1.2 + s.random() * 2.4), -3.6, 3.6), a = 1.2 + s.random() * 6;
      f.swing = 0; strike(s, 1, a, l, Math.min(TENNIS.shotMax, TENNIS.shot + s.rally * TENNIS.shotGain));
    }
  } else move(f, 1, TENNIS.length - 1, s.ball.l * .5, speed * .5, dt);
}

export function createTennis(seed: number): TennisState {
  const s = { phase: 'serve', timer: 0, score: [0, 0], server: 0, rally: 0, longest: 0, lastPoint: null, lastHit: 0, bounces: 0, landed: false, plan: null, events: [], random: rng(seed) } as unknown as TennisState;
  serve(s);
  return s;
}

export function stepTennis(s: TennisState, input: TennisInput, dt: number): TennisState {
  s.events = [];
  // Before the check for the end, so a swing still going at the last point is finished under the result.
  for (const p of [s.you, s.fairy]) if (p.swing !== null) { p.swing += dt; if (p.swing >= TENNIS.swing) p.swing = null; }
  if (s.phase === 'over') return s;
  s.timer += dt;
  if (s.phase === 'point') { if (s.timer >= 1.6) serve(s); return s; }
  // The knight runs where the stick says; a swing starts on the button and meets a ball in reach within its window.
  const you = s.you, len = Math.hypot(input.x, input.y), k = len > 1 ? 1 / len : 1;
  you.va = input.y * k * TENNIS.speed; you.vl = input.x * k * TENNIS.speed;
  if (input.swing && you.swing === null) you.swing = 0;
  if (s.phase === 'serve') {
    if (s.server === 0) {
      you.l = clamp(you.l + you.vl * dt, -TENNIS.halfWidth, TENNIS.halfWidth); you.va = 0;
      s.ball.a = you.a + .4; s.ball.l = you.l + .5; s.ball.h = 1.1 + Math.sin(Math.min(1, s.timer) * Math.PI) * .9;
      if (you.swing !== null || s.timer >= TENNIS.autoServe) {
        if (you.swing === null) you.swing = 0;
        s.ball.h = 2.2; s.phase = 'rally';
        strike(s, 0, 13 + s.random() * 3, clamp(-you.l * .6 + input.x * 2, -3.4, 3.4), TENNIS.shot);
      }
    } else if (s.timer >= TENNIS.serveWait) {
      s.fairy.swing = 0; s.ball.h = 2.2; s.phase = 'rally';
      strike(s, 1, 3 + s.random() * 3, (s.random() - .5) * 5, TENNIS.shot);
    }
    return s;
  }
  you.a += you.va * dt; you.l += you.vl * dt; clampPlayer(you, 0);
  if (you.swing !== null && you.swing <= TENNIS.window && s.lastHit === 1 && s.ball.va < 0 && (!s.landed || s.bounces === 1) && inReach(you, s)) {
    // Deep or short with the stick, across with the stick and where the ball meets the sword.
    const across = clamp(input.x * 3 + (s.ball.l - you.l) * 1.1, -4.6, 4.6), deep = clamp(15 + input.y * 2.2, 11.5, 17.4);
    strike(s, 0, deep, across, Math.min(TENNIS.shotMax, TENNIS.shot + s.rally * TENNIS.shotGain));
  }
  fairyThink(s, dt);
  // The ball.
  const b = s.ball, g = TENNIS.gravity;
  b.a += b.va * dt; b.l += b.vl * dt; b.h += b.vh * dt - g * dt * dt / 2; b.vh -= g * dt;
  if (b.h <= 0 && b.vh < 0) {
    b.h = 0; b.vh = -b.vh * TENNIS.restitution; b.va *= TENNIS.skid; b.vl *= TENNIS.skid;
    s.events.push('bounce');
    const side = sideOf(b.a);
    if (!s.landed) {
      s.landed = true; s.bounces = 1;
      const inside = Math.abs(b.l) <= TENNIS.halfWidth && b.a >= 0 && b.a <= TENNIS.length;
      if (side === s.lastHit) { s.events.push('net'); point(s, s.lastHit === 0 ? 1 : 0); return s; }
      if (!inside) { point(s, s.lastHit === 0 ? 1 : 0); return s; }
    } else { s.bounces++; if (s.bounces >= 2) { point(s, side === 0 ? 1 : 0); return s; } }
  }
  // Past a player and gone.
  if (b.a < -6 || b.a > TENNIS.length + 6 || Math.abs(b.l) > 10) {
    if (!s.landed) point(s, s.lastHit === 0 ? 1 : 0); else point(s, sideOf(b.a) === 0 ? 1 : 0);
  }
  return s;
}

export function tennisHud(s: TennisState): { score: string; status: string; call?: string } {
  const call = s.phase === 'point' ? (s.lastPoint === 0 ? '得分！' : '失分') : s.phase === 'over' ? (s.score[0] > s.score[1] ? '你贏了！' : '妖精獲勝') : s.phase === 'serve' && s.server === 0 ? '揮劍發球' : undefined;
  return { score: `${s.score[0]} — ${s.score[1]}`, status: s.phase === 'rally' ? `連續 ${s.rally} 球` : `${TENNIS.target} 分勝`, call };
}

export function tennisResult(s: TennisState): MinigameResult | null {
  if (s.phase !== 'over') return null;
  const won = s.score[0] > s.score[1], score = Math.max(0, s.score[0] * 100 + s.longest * 20 + (won ? 300 : 0) - s.score[1] * 40);
  return { score, grade: won ? gradeOf(TENNIS.target - s.score[1], 5, 3, 0) : 'C', line: `${s.score[0]} — ${s.score[1]}${won ? ' 勝利' : ' 落敗'}，最長連續 ${s.longest} 球` };
}
