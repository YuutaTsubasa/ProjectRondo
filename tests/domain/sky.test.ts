import { describe, expect, it } from 'vitest';
import { DAY_MINUTES, SKY_CHOICES, advanceClock, createWorldClock, moonlit, morningSun, skyAt } from '../../src/domain/sky/dayCycle';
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
  it('brings the sun up out of the sea in the east, and on to where it stands all day', () => {
    expect(morningSun(5.2)).toBeNull(); expect(morningSun(9)).toBeNull(); expect(morningSun(18)).toBeNull();
    expect(morningSun(5.31)!.y).toBeLessThan(0); expect(morningSun(6.05)!.y).toBeGreaterThan(0);
    let last = -1;
    for (let hour = 5.3; hour < 9; hour += .05) {
      const { x, y, z } = morningSun(hour)!;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1); expect(x).toBeLessThan(0); expect(y).toBeGreaterThanOrEqual(last); last = y;
    }
    // The light the region's midday is made with, (.5, -1, .45), comes from here.
    const end = morningSun(8.999)!, noon = Math.hypot(.5, 1, .45);
    expect(end.x).toBeCloseTo(-.5 / noon, 2); expect(end.y).toBeCloseTo(1 / noon, 2); expect(end.z).toBeCloseTo(-.45 / noon, 2);
  });
  it('shows the disc only in the morning', () => {
    expect(skyAt(advanceClock(createWorldClock(), 0, 'dawn')).halo).toBeGreaterThan(.9);
    for (const hour of [0, 4, 8, 12, 18, 22]) expect(skyAt(hour).halo).toBe(0);
  });
  it('lets the glow grow from nothing, as no sun is shown before it comes up', () => {
    for (let hour = 0; hour < 24; hour += .01) if (!morningSun(hour)) expect(skyAt(hour).halo).toBeLessThan(.01);
    expect(skyAt(5.31).halo).toBeLessThan(.03); expect(skyAt(5.8).halo).toBeGreaterThan(.6);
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
