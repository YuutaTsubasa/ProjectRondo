import { describe, expect, it } from 'vitest';
import { OUTDOOR_SPEED_STAGES, SPEED_STAGES, getSpeedStage } from '../../../src/domain/speed/speedStages';
import { NO_INPUT, SPEED, createSpeedRun, restartAt, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';
import { pilot } from '../../../src/domain/speed/speedPilot';

const stage = getSpeedStage('course'), { checkpoints, obstacles, rails } = stage;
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
const at = (s: number, v = 0): SpeedRun => Object.assign(createSpeedRun(stage), { s, y: stage.at(s).y, v });

describe.each([...SPEED_STAGES, ...OUTDOOR_SPEED_STAGES].map(s => [s.id, s] as const))('speed stage %s', (_id, stage) => {
  it.each([30, 60, 144])('can be run clean at %i fps, in time for the top rank', fps => {
    const run = createSpeedRun(stage), events = play(run, r => pilot(r), 150, fps);
    expect(trouble(events)).toEqual([]);
    expect(run.finished).toBe(true);
    expect(run.time).toBeGreaterThan(38); expect(run.time).toBeLessThan(stage.times[0]);
    for (const move of ['jump', 'boost', 'slide', 'homing', 'rail', 'hop', 'pad'] as const) if ((move !== 'pad' || stage.pads.length) && (move !== 'homing' || stage.targets.some(t => t.kind === 'crystal'))) expect(events.some(e => e.event === move), move).toBe(true);
  });
  it('never needs the boost', () => {
    const run = createSpeedRun(stage), events = play(run, r => pilot(r, false), 200);
    expect(trouble(events)).toEqual([]);
    expect(run.finished).toBe(true); expect(run.time).toBeLessThan(stage.times[2]);
  });
  it('cannot be finished by only holding forward', () => {
    const run = createSpeedRun(stage); play(run, () => FORWARD, 200);
    expect(run.finished).toBe(false); expect(run.falls).toBeGreaterThan(0);
  });
  it('leads on to the goal from every checkpoint, even with no energy', () => {
    stage.checkpoints.forEach(({ s, label }, i) => {
      expect(stage.roadAt(s), label).toBeDefined();
      const run = createSpeedRun(stage); run.energy = 0; restartAt(run, i);
      play(run, r => pilot(r), 150);
      expect([run.finished, run.falls], label).toEqual([true, 0]);
    });
  });
  it('keeps every part of the route beside or well above the rest of it, and above the sea', () => {
    for (let a = 0; a < stage.length; a += 10) for (let b = a + 60; b < stage.length; b += 10) {
      const p = stage.at(a), q = stage.at(b);
      if (Math.hypot(p.x - q.x, p.z - q.z) < 30) expect(Math.abs(p.y - q.y), `${a} and ${b}`).toBeGreaterThan(12);
    }
    for (let s = 0; s <= stage.length; s += 10) expect(stage.at(s).y, `height at ${s}`).toBeGreaterThan(5);
  });
  it('has something to do all along, and puts everything where it can be reached', () => {
    const busy = [0, ...[...stage.obstacles, ...stage.targets, ...stage.pads, ...stage.springs].map(o => o.s), stage.goal].sort((a, b) => a - b);
    for (let i = 1; i < busy.length; i++) expect(busy[i] - busy[i - 1], `after ${busy[i - 1]}`).toBeLessThan(330);
    const beams = stage.obstacles.filter(o => o.kind === 'low' || o.kind === 'high').sort((a, b) => a.s - b.s);
    beams.slice(1).forEach((o, i) => { if (o.kind === 'high' && beams[i].kind === 'low') expect(o.s - beams[i].s, `room to land before ${o.s}`).toBeGreaterThanOrEqual(50); });
    for (const o of [...stage.obstacles.filter(o => o.kind !== 'spike'), ...stage.targets.filter(t => t.kind === 'guard'), ...stage.pads, ...stage.springs]) expect(stage.roadAt(o.s), String(o.s)).toBeDefined();
    for (const c of stage.coins) {
      expect(Math.abs(c.d)).toBeLessThanOrEqual(stage.laneHalf(c.s) - SPEED.edge);
      expect(stage.roadAt(c.s) ?? stage.rails.find(r => c.s >= r.from && c.s <= r.to), `coin at ${c.s}`).toBeDefined();
      expect(stage.obstacles.filter(o => !o.sweep && Math.abs(o.s - c.s) < 3 && Math.abs(o.d - c.d) < o.half), `coin at ${c.s}`).toEqual([]);
    }
    // A road only changes width across a gap.
    stage.roads.slice(1).forEach((r, i) => expect(r.from).toBeGreaterThan(stage.roads[i].to));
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
    const beam = obstacles.find(o => o.kind === 'high')!.s;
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
    const run = at(rails[0].to - 5, SPEED.railMin); Object.assign(run, { mode: 'rail', rail: rails[0], d: rails[0].d });
    play(run, () => NO_INPUT, 3, 60, r => r.mode === 'ground');
    expect(run.mode).toBe('ground'); expect(run.falls).toBe(0);
  });
  it('returns to the last checkpoint after a fall, with the crystals back and energy to boost', () => {
    const run = at(1230, 34); run.checkpoint = 5; run.energy = 0; run.downTargets.add(5);
    play(run, () => FORWARD, 5, 60, r => r.falls > 0);
    expect(run.falls).toBe(1); expect(run.s).toBeCloseTo(checkpoints[5].s, 0); expect(run.downTargets.has(5)).toBe(false); expect(run.energy).toBeGreaterThan(.5);
  });
});
