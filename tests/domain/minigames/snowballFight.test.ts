import { describe, expect, it } from 'vitest';
import { SNOW, createSnowball, exposed, kidSpot, lob, snowballResult, stepSnowball, upFor, windingUp, type SnowInput, type SnowState } from '../../../src/domain/minigames/snowballFight';

const DT = 1 / 60;
/** Plays until the game ends or `limit` seconds pass, `bot` choosing the knight's controls. */
function play(seed: number, bot: (s: SnowState) => SnowInput, limit = 90) {
  const s = createSnowball(seed);
  let t = 0;
  for (; t < limit && !s.over; t += DT) stepSnowball(s, bot(s), DT);
  return { s, t };
}
const idle = (): SnowInput => ({ x: 0, y: 0, throw: false, duck: false });
/**
 * Aims at a child who will still be up when a ball gets there, the ones winding up first; throws once the aim is
 * on it; ducks while one of theirs is about to arrive.
 */
function thrower(s: SnowState): SnowInput {
  const duck = s.theirs.some(b => b.t > 0 && b.t < .3);
  const flight = (kid: SnowState['kids'][number]) => Math.hypot(kidSpot(kid).x - s.knight.x, kidSpot(kid).d - SNOW.hand.d) / SNOW.throwSpeed;
  const targets = s.kids.filter(k => exposed(k) && upFor(k) > flight(k) + .25 && !s.yours.some(b => b.t > 0 && Math.hypot(b.target.x - kidSpot(k).x, b.target.d - kidSpot(k).d) < .5));
  targets.sort((a, b) => Number(windingUp(b)) - Number(windingUp(a)) || upFor(b) - upFor(a));
  const kid = targets[0];
  if (!kid) return { x: 0, y: 0, throw: false, duck };
  const at = kidSpot(kid), dx = at.x - s.aim.x, dd = at.d - s.aim.d;
  const on = Math.abs(dx) < .3 && Math.abs(dd) < .3;
  return { x: Math.max(-1, Math.min(1, dx * 4)), y: Math.max(-1, Math.min(1, dd * 4)), throw: on, duck };
}

describe('snowball fight', () => {
  it('finishes a throw still going when the game ends', () => {
    const { s } = play(1, idle);
    s.knight.throwing = .1;
    for (let t = 0; t < .5; t += DT) stepSnowball(s, idle(), DT);
    expect(s.knight.throwing).toBeNull(); expect(s.over).toBe(true);
  });

  it('lets a knight who aims at risen children and ducks their throws score well and see the minute out', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { s } = play(seed, thrower), result = snowballResult(s)!;
      expect(s.over, `seed ${seed}`).toBe(true);
      expect(s.lives, `seed ${seed}`).toBeGreaterThan(0);
      expect(s.hits, `seed ${seed}`).toBeGreaterThanOrEqual(20);
      expect(s.hits / s.thrown, `seed ${seed}`).toBeGreaterThan(.7);
      expect(s.best, `seed ${seed}`).toBeGreaterThanOrEqual(5);
      expect(['S', 'A'], `seed ${seed}: ${result.score}`).toContain(result.grade);
    }
  });

  it('hits a knight who stands still three times and ends the game early', () => {
    for (const seed of [1, 2, 3]) {
      const { s, t } = play(seed, idle), result = snowballResult(s)!;
      expect(s.over).toBe(true); expect(s.lives).toBe(0);
      expect(t).toBeLessThan(SNOW.seconds - 10);
      expect(result.grade).toBe('C'); expect(result.line).toContain('被打中三次');
    }
  });

  it('misses with a throw at a wall nobody is behind, and breaks the combo', () => {
    const s = createSnowball(1);
    s.combo = 4; s.nextKid = 99;
    stepSnowball(s, { x: 0, y: 0, throw: true, duck: false }, DT);
    expect(s.yours).toHaveLength(1);
    const events: string[] = [];
    for (let t = 0; t < 2 && (s.yours.length || !events.length); t += DT) { stepSnowball(s, idle(), DT); events.push(...s.events); }
    expect(events).toContain('miss'); expect(events).not.toContain('hit');
    expect(s.hits).toBe(0); expect(s.combo).toBe(0);
  });

  it('hits a child who is up when the ball arrives, not one who has ducked by then', () => {
    const at = { x: SNOW.walls[3].x, d: SNOW.walls[3].d + SNOW.behind };
    for (const [stay, hit] of [[2, true], [.1, false]] as const) {
      const s = createSnowball(1);
      s.nextKid = 99; s.kids.push({ wall: 3, age: SNOW.rise, stay, windAt: null, thrown: false, hit: null });
      stepSnowball(s, { x: 0, y: 0, throw: true, duck: false }, DT);
      for (let t = 0; t < 2 && s.yours.some(b => b.t > 0); t += DT) stepSnowball(s, idle(), DT);
      expect(s.hits, `stay ${stay}`).toBe(hit ? 1 : 0);
      expect(s.aim).toEqual(at);
    }
  });

  it('lets their snowballs fly over a ducking knight, or past one who stepped aside', () => {
    for (const dodge of ['duck', 'step'] as const) {
      const s = createSnowball(1);
      s.nextKid = 99; s.theirs.push(lob(0, 12.4, SNOW.kidHand, 0, 0, SNOW.knightChest, SNOW.kidSpeed));
      for (let t = 0; t < 3 && s.theirs.length; t += DT) stepSnowball(s, { x: dodge === 'step' ? -1 : 0, y: 0, throw: false, duck: dodge === 'duck' }, DT);
      expect(s.lives, dodge).toBe(SNOW.lives); expect(s.dodged, dodge).toBe(1);
    }
  });

  it('lands a lobbed ball on its target', () => {
    const b = lob(1, .3, 1.6, -4, 12.6, 1, SNOW.throwSpeed), t = b.t;
    const h = b.h + b.vh * t - SNOW.gravity * t * t / 2;
    expect(b.x + b.vx * t).toBeCloseTo(-4, 6); expect(b.d + b.vd * t).toBeCloseTo(12.6, 6); expect(h).toBeCloseTo(1, 6);
  });
});
