import { describe, expect, it } from 'vitest';
import { CHECKPOINTS, GOAL, OBSTACLES, RAILS, ROADS, ROUTE_LENGTH, roadAt, routeAt } from '../../../src/domain/speed/speedRoute';
import { NO_INPUT, SPEED, createSpeedRun, restartAt, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';
import { pilot } from '../../../src/domain/speed/speedPilot';

const FORWARD: SpeedInput = { ...NO_INPUT, y: 1 };
function play(run: SpeedRun, input: (run: SpeedRun) => SpeedInput, seconds: number, fps = 60, until: (run: SpeedRun) => boolean = r => r.finished) {
  const events: { event: SpeedEvent; s: number }[] = [];
  for (let i = 0; i < seconds * fps && !until(run); i++) {
    const s = Math.round(run.s);
    for (const event of stepSpeedRun(run, input(run), 1 / fps)) events.push({ event, s });
  }
  return events;
}
const trouble = (events: { event: SpeedEvent; s: number }[]) => events.filter(e => e.event === 'hurt' || e.event === 'fall');
const at = (s: number, v = 0): SpeedRun => Object.assign(createSpeedRun(), { s, y: routeAt(s).y, v });

describe('speed test stage', () => {
  it.each([30, 60, 144])('is about a minute long and can be run clean at %i fps', fps => {
    const run = createSpeedRun(), events = play(run, r => pilot(r), 150, fps);
    expect(trouble(events)).toEqual([]);
    expect(run.finished).toBe(true);
    expect(run.time).toBeGreaterThan(40); expect(run.time).toBeLessThan(60);
    for (const move of ['jump', 'boost', 'slide', 'homing', 'spring', 'rail', 'hop', 'pad'] as const) expect(events.some(e => e.event === move), move).toBe(true);
  });
  it('never needs the boost', () => {
    const run = createSpeedRun(), events = play(run, r => pilot(r, false), 150);
    expect(trouble(events)).toEqual([]);
    expect(run.finished).toBe(true);
  });
  it('cannot be finished by only holding forward', () => {
    const run = createSpeedRun(); play(run, () => FORWARD, 120);
    expect(run.finished).toBe(false); expect(run.falls).toBeGreaterThan(0);
  });
  it.each(CHECKPOINTS.map((s, i) => [i, s]))('checkpoint %i stands on a road and leads to the goal', (i, s) => {
    expect(roadAt(s)).toBeDefined();
    const run = createSpeedRun(); run.energy = 0; restartAt(run, i);
    play(run, r => pilot(r), 150);
    expect(run.finished).toBe(true); expect(run.falls).toBe(0);
  });
  it('keeps every part of the route clear of the rest of it', () => {
    let nearest = Infinity;
    for (let a = 0; a < ROUTE_LENGTH; a += 10) for (let b = a + 60; b < ROUTE_LENGTH; b += 10) {
      const p = routeAt(a), q = routeAt(b);
      nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.z - q.z));
    }
    expect(nearest).toBeGreaterThan(30); expect(ROADS.at(-1)!.from).toBeLessThan(GOAL);
  });
});

describe('speed movement', () => {
  it('drops back to a run soon after the boost is released, and braking stops', () => {
    const run = at(20);
    play(run, () => ({ ...FORWARD, boost: true }), 1.2); expect(run.v).toBeGreaterThan(60);
    play(run, () => FORWARD, .5); expect(run.v).toBeLessThan(SPEED.run + 1);
    play(run, () => ({ ...NO_INPUT, y: -1 }), .5); expect(run.v).toBeLessThanOrEqual(0);
  });
  it('holds the knight on the road however hard the stick is pushed', () => {
    const run = at(20, 34); play(run, () => ({ ...FORWARD, x: 1, boost: true }), 9, 60, r => r.s > 300);
    expect(run.s).toBeGreaterThan(300); expect(run.d).toBeCloseTo(6.3, 1);
  });
  it('slides under a high beam and trips on it standing, but keeps moving', () => {
    const beam = OBSTACLES.find(o => o.kind === 'high')!.s;
    for (const slide of [true, false]) {
      const run = at(beam - 20, 34); play(run, () => ({ ...FORWARD, slide }), 2, 60, r => r.s > beam + 5);
      expect(run.hits).toBe(slide ? 0 : 1); expect(run.v).toBeGreaterThan(10);
    }
  });
  it('is hurt by running into a guard and breaks it with the boost or a slide', () => {
    for (const [input, hits] of [[FORWARD, 1], [{ ...FORWARD, boost: true }, 0], [{ ...FORWARD, slide: true }, 0]] as const) {
      const run = at(800, 34); play(run, () => input, 2, 60, r => r.s > 820);
      expect(run.hits).toBe(hits);
    }
  });
  it('always carries from the end of a rail to the next road, even at the slowest', () => {
    const run = at(RAILS[0].to - 5, SPEED.railMin); Object.assign(run, { mode: 'rail', rail: RAILS[0], d: RAILS[0].d });
    play(run, () => NO_INPUT, 3, 60, r => r.mode === 'ground');
    expect(run.mode).toBe('ground'); expect(run.falls).toBe(0);
  });
  it('returns to the last checkpoint after a fall, with the crystals back and energy to boost', () => {
    const run = at(1230, 34); run.checkpoint = 5; run.energy = 0; run.downTargets.add(5);
    play(run, () => FORWARD, 5, 60, r => r.falls > 0);
    expect(run.falls).toBe(1); expect(run.s).toBeCloseTo(CHECKPOINTS[5], 0); expect(run.downTargets.has(5)).toBe(false); expect(run.energy).toBeGreaterThan(.5);
  });
});
