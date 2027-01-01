import { describe, expect, it } from 'vitest';
import { DAY_MINUTES, SKY_CHOICES, advanceClock, createWorldClock, moonlit, skyAt } from '../../src/domain/sky/dayCycle';
import { MAX_ALOFT, ROUND, burstLife, shell, showOn } from '../../src/domain/sky/fireworksShow';

describe('the day', () => {
  it('runs without a jump, over midnight too', () => {
    const flat = (hour: number) => Object.values(skyAt(hour)).flat() as number[];
    for (let hour = 0; hour < 24; hour += .02) {
      const a = flat(hour), b = flat(hour + .02);
      for (let i = 0; i < a.length; i++) { expect(Number.isFinite(a[i])).toBe(true); expect(Math.abs(a[i] - b[i])).toBeLessThan(.12); }
    }
  });
  it('is the old midday by day, and lit by lamps and stars at night', () => {
    expect(skyAt(12)).toMatchObject({ sunPower: 2.9, ambientPower: .36, glow: 1, stars: 0, lamps: 0, sea: [1, 1, 1] });
    expect(skyAt(22)).toMatchObject({ stars: 1, lamps: 1 });
    expect(skyAt(22).sunPower).toBeLessThan(1);
  });
  it('swaps sun and moon only while the light is faint', () => {
    for (let hour = 0; hour < 24; hour += .01) if (moonlit(hour) !== moonlit(hour + .01)) expect(skyAt(hour).sunPower).toBeLessThan(.2);
  });
  it('takes its minutes to go round, and stands still when the sky is held', () => {
    const clock = createWorldClock(9);
    expect(advanceClock(clock, DAY_MINUTES * 60 / 2, 'flow')).toBeCloseTo(21);
    expect(advanceClock(clock, DAY_MINUTES * 60 / 2, 'flow')).toBeCloseTo(9);
    for (const choice of SKY_CHOICES.filter(c => c !== 'flow')) advanceClock(clock, 500, choice);
    expect(clock.hour).toBeCloseTo(9);
    expect(showOn(advanceClock(clock, 0, 'night'))).toBe(true);
    expect(showOn(advanceClock(clock, 0, 'dusk'))).toBe(false);
  });
});

describe('the fireworks', () => {
  it('go up in order, the same every night, and never need more shells than there are', () => {
    const shells = Array.from({ length: 200 }, (_, i) => shell(i));
    expect(shell(37)).toEqual(shells[37]);
    shells.forEach((s, i) => { if (i) expect(s.at).toBeGreaterThanOrEqual(shells[i - 1].at); });
    for (let t = 0; t < ROUND * 4; t += .1) expect(shells.filter(s => s.at <= t && t <= s.at + s.climb + burstLife(s.kind)).length).toBeLessThanOrEqual(MAX_ALOFT);
  });
  it('open clear of the sea', () => { for (let i = 0; i < 200; i++) { const s = shell(i); expect(s.up - s.reach).toBeGreaterThan(20); } });
});
