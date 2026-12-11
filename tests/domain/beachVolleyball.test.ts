import { describe, expect, it } from 'vitest';
import { COURT, NO_INPUT, createBeachMatch, hitSphere, stepMatch, type VolleyInput } from '../../src/domain/volleyball/beachMatch';
import { AI_SKILL, createBeachAi } from '../../src/domain/volleyball/beachAi';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const idle: [VolleyInput, VolleyInput] = [NO_INPUT, NO_INPUT];

describe('beach volleyball', () => {
  it('gives the point to the other side when the serve falls untouched', () => {
    const m = createBeachMatch(5, 0);
    m.players[0].a = 40;
    for (let i = 0; i < 400 && m.score[1] === 0; i++) stepMatch(m, idle);
    expect(m.score).toEqual([0, 1]);
  });

  it('bumps a ball that falls on a player back up', () => {
    const m = createBeachMatch(5, 0);
    for (let i = 0; i < 200 && !m.events.some(e => e.type === 'hit'); i++) stepMatch(m, idle);
    expect(m.events.some(e => e.type === 'hit')).toBe(true);
    expect(m.ball.vy).toBeLessThan(0);
  });

  it('spikes when a player in the air presses hit as the ball reaches them', () => {
    const m = createBeachMatch(5, 0);
    m.phase = 'rally';
    const jump: VolleyInput = { ...NO_INPUT, jump: true };
    for (let i = 0; i < 8; i++) { Object.assign(m.ball, { a: 800, y: 100, va: 0, vy: 0 }); stepMatch(m, [jump, NO_INPUT]); }
    const p = m.players[0], s = hitSphere(p);
    expect(p.onGround).toBe(false);
    Object.assign(m.ball, { a: s.a + 20, l: 0, y: s.y - 40, va: 0, vl: 0, vy: 0 });
    stepMatch(m, [{ ...NO_INPUT, forward: 1, hit: true, hitPressed: true }, NO_INPUT]);
    expect(m.events.some(e => e.type === 'spike')).toBe(true);
    expect(m.ball.va).toBeGreaterThan(15);
    expect(m.ball.vy).toBeGreaterThan(0);
  });

  it('keeps each player on their own side of the net and inside the court', () => {
    const m = createBeachMatch(5, 0);
    m.phase = 'rally';
    for (let i = 0; i < 200; i++) stepMatch(m, [{ ...NO_INPUT, forward: 1, right: 1 }, { ...NO_INPUT, forward: 1, right: -1 }]);
    expect(m.players[0].a).toBeLessThan(COURT.net);
    expect(m.players[1].a).toBeGreaterThan(COURT.net);
    expect(Math.abs(m.players[0].l)).toBeLessThanOrEqual(COURT.lateral);
  });

  it('lets two computer players finish a match with rallies', () => {
    const m = createBeachMatch(7, 0), left = createBeachAi(0, AI_SKILL.normal, seeded(3)), right = createBeachAi(1, AI_SKILL.normal, seeded(4));
    let touches = 0;
    for (let i = 0; i < 60 * 60 * 10 && m.phase !== 'over'; i++) {
      stepMatch(m, [left(m), right(m)]);
      touches += m.events.filter(e => e.type === 'hit' || e.type === 'spike').length;
    }
    expect(m.phase).toBe('over');
    expect(Math.max(...m.score)).toBe(7);
    expect(touches).toBeGreaterThan(20);
  });
});
