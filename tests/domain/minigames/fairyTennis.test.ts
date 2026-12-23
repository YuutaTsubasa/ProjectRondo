import { describe, expect, it } from 'vitest';
import { TENNIS, createTennis, landing, stepTennis, strike, tennisResult, type TennisInput, type TennisState } from '../../../src/domain/minigames/fairyTennis';

const DT = 1 / 60;
/** Plays until the match ends or `limit` seconds pass, `bot` choosing the knight's controls. */
function play(seed: number, bot: (s: TennisState) => TennisInput, limit = 600) {
  const s = createTennis(seed);
  for (let t = 0; t < limit && s.phase !== 'over'; t += DT) stepTennis(s, bot(s), DT);
  return s;
}
const idle = (): TennisInput => ({ x: 0, y: 0, swing: false });
/** Runs to where the ball will come down, a step behind it, and swings once it is close. */
function chaser(s: TennisState): TennisInput {
  const b = s.ball, you = s.you;
  if (s.phase === 'serve') return { x: 0, y: 0, swing: s.server === 0 };
  if (s.lastHit !== 1 || b.va >= 0) return { x: -you.l / 3, y: (-.5 - you.a) / 3, swing: false };
  const land = s.landed ? { a: b.a + b.va * .25, l: b.l + b.vl * .25 } : landing(s);
  const wantA = Math.min(land.a - 1.2, 8), da = wantA - you.a, dl = land.l - you.l, d = Math.hypot(da, dl);
  const near = Math.hypot(b.a - you.a, b.l - you.l) < TENNIS.reach && b.h < TENNIS.reachHeight;
  return { x: d > .15 ? dl / Math.max(d, 1) : 0, y: d > .15 ? da / Math.max(d, 1) : 0, swing: near && (s.landed ? s.bounces === 1 : b.a < 6) };
}

describe('fairy tennis', () => {
  it('finishes a swing still going at the last point, so its trail does not hang under the result', () => {
    const s = play(3, idle);
    s.you.swing = .1; s.fairy.swing = .1;
    const score = [...s.score];
    for (let t = 0; t < TENNIS.swing; t += DT) stepTennis(s, idle(), DT);
    expect([s.you.swing, s.fairy.swing]).toEqual([null, null]);
    expect(s.score).toEqual(score); expect(s.phase).toBe('over');
  });

  it('lets the fairy beat a knight who stands still (its serves alone, which she now and then misjudges)', () => {
    const s = play(3, idle);
    expect(s.phase).toBe('over');
    expect(s.score[1]).toBe(TENNIS.target); expect(s.score[0]).toBeLessThanOrEqual(2);
    expect(tennisResult(s)?.grade).toBe('C');
  });

  it('plays real rallies with a knight who chases the ball, and ends the match at five', () => {
    let won = 0, longest = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = play(seed, chaser);
      expect(s.phase, `seed ${seed}`).toBe('over');
      expect(Math.max(...s.score)).toBe(TENNIS.target);
      if (s.score[0] > s.score[1]) won++;
      longest = Math.max(longest, s.longest);
    }
    expect(won).toBeGreaterThan(0);
    expect(longest).toBeGreaterThanOrEqual(4);
  });

  it('sends every shot over the net and down where it was aimed', () => {
    for (const [a, l, h] of [[0, 0, 1], [7.5, 3, .4], [-2, -4, 2.2], [17, 2, .6]] as const) {
      const s = createTennis(1);
      s.phase = 'rally'; s.ball = { a, l, h, va: 0, vl: 0, vh: 0 };
      const to = a < TENNIS.net ? { a: 15, l: -2 } : { a: 4, l: 1 };
      strike(s, a < TENNIS.net ? 0 : 1, to.a, to.l, 14);
      const land = landing(s);
      expect(land.a).toBeCloseTo(to.a, 3); expect(land.l).toBeCloseTo(to.l, 3);
      const tc = (TENNIS.net - a) / s.ball.va, over = h + s.ball.vh * tc - TENNIS.gravity * tc * tc / 2;
      expect(over).toBeGreaterThan(TENNIS.netHeight);
    }
  });

  it('gives the point away for a shot that lands wide', () => {
    const s = createTennis(1);
    s.phase = 'rally'; s.ball = { a: 2, l: 0, h: 1, va: 0, vl: 0, vh: 0 };
    strike(s, 0, 14, TENNIS.halfWidth + 1.5, 12);
    for (let t = 0; t < 4 && s.phase === 'rally'; t += DT) stepTennis(s, idle(), DT);
    expect(s.score).toEqual([0, 1]);
  });
});
