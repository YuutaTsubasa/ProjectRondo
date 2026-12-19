import { describe, expect, it } from 'vitest';
import { createSpeedStage, layOut, layOutPath, type Floor } from '../../../src/domain/speed/speedStage';
import { SPEED, createSpeedRun, stepSpeedRun, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';

const RUN: SpeedInput = { x: 0, y: 1, jump: false, attack: false, slide: false, boost: false };
const BACK: SpeedInput = { ...RUN, y: -1 };
const text = { id: 'course', number: 'T', title: 't', subtitle: 't', description: 't', objective: 't', tip: 't', times: [60, 70, 80, 90] } as const;
const steps = (run: SpeedRun, input: SpeedInput, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) stepSpeedRun(run, input, 1 / 60); };

describe('footing off the road', () => {
  // A level road from 0 to 100, a gap to 140, and the road again; the layout runs north (+Z) from the origin.
  const layout = layOut(10, [{ length: 100, checkpoint: [2, 'a'] }, { length: 100, gap: [40, 100] }, { length: 200 }]);

  it('falls through a gap with nothing under it', () => {
    const run = createSpeedRun(createSpeedStage(text, layout));
    Object.assign(run, { s: 140, v: 10 });
    steps(run, { ...RUN, y: 0 }, 2);
    expect(run.falls).toBe(1);
  });

  it('lands on the ground a place has under a gap, and walks on it', () => {
    const floor: Floor = (_x, z, ceiling) => z > 130 && z < 205 && ceiling >= 9 ? 9 : null;
    const run = createSpeedRun(createSpeedStage(text, layout, floor));
    Object.assign(run, { s: 139, v: 12 });
    steps(run, { ...RUN, y: 0 }, .6);
    expect(run).toMatchObject({ mode: 'ground', y: 9, falls: 0 });
    // A metre below the road ahead is a kerb too high to step onto, so it stops the knight until it jumps.
    steps(run, RUN, 4);
    expect(run.s).toBeLessThan(200);
    expect(run.mode).toBe('ground');
    steps(run, { ...RUN, jump: true }, .1); steps(run, RUN, 1);
    expect(run.s).toBeGreaterThan(200);
    expect(run.y).toBe(10);
  });

  it('a pit no jump climbs out of ends the try', () => {
    const floor: Floor = (_x, z, ceiling) => z > 130 && z < 205 && ceiling >= 4 ? 4 : null;
    const run = createSpeedRun(createSpeedStage(text, layout, floor));
    Object.assign(run, { s: 139, v: 12 });
    steps(run, { ...RUN, y: 0 }, 2);
    expect(run.falls).toBe(1);
  });

  it('a fall from one turn of a spiral lands on the turn below', () => {
    // Twice round a circle 13 m across, climbing 9 m a turn, with a gap a little way into the second turn.
    const point = (deg: number, y: number) => [13 * Math.sin(deg * Math.PI / 180), 13 * Math.cos(deg * Math.PI / 180), y] as const;
    const legs = Array.from({ length: 16 }, (_, i) => ({ to: point((i + 1) * 45, (i + 1) * 9 / 8), ...(i === 0 ? { checkpoint: [1, 'a'] as const } : {}), ...(i === 10 ? { gap: [0, Infinity] as const } : {}) }));
    const stage = createSpeedStage(text, layOutPath(point(0, 0), legs));
    const gap = stage.roads[0].to, run = createSpeedRun(stage);
    Object.assign(run, { s: gap + 3, y: stage.at(gap).y, mode: 'air', up: 0, v: 0 });
    steps(run, { ...RUN, y: 0 }, 1);
    expect(run.mode).toBe('ground');
    expect(run.falls).toBe(0);
    // One turn round, about 82 m, further back.
    expect(gap + 3 - run.s).toBeGreaterThan(70);
  });
});

describe('side-on', () => {
  const stage = createSpeedStage(text, layOut(0, [{ length: 300, side: true, checkpoint: [2, 'a'] }]));

  it('left turns the knight round to run back along the screen as fast as on, on foot and in the air', () => {
    const left: SpeedInput = { ...RUN, y: 0, x: -1 }, right: SpeedInput = { ...RUN, y: 0, x: 1 };
    const run = createSpeedRun(stage);
    Object.assign(run, { s: 150 });
    steps(run, left, 3);
    expect(run.dir).toBe(-1);
    expect(run.v).toBeCloseTo(-SPEED.run, 0);
    expect(run.s).toBeLessThan(100);
    // Left keeps it running back.
    steps(run, left, .3);
    expect(run.v).toBeCloseTo(-SPEED.run, 0);
    // In the air it turns round as well.
    steps(run, { ...right, jump: true }, .05); steps(run, right, .8);
    expect(run.dir).toBe(1);
    expect(run.v).toBeGreaterThan(0);
  });

  it('the boost works side-on', () => {
    const run = createSpeedRun(stage);
    Object.assign(run, { s: 20, v: 20 });
    steps(run, { ...RUN, boost: true }, .5);
    expect(run.boosting).toBe(true);
    expect(run.v).toBeGreaterThan(SPEED.run);
  });

  it('a closed gate holds a knight coming back to it on the far side', () => {
    const gated = createSpeedStage(text, layOut(0, [{ length: 100, checkpoint: [2, 'a'], guards: [[30, 0]], gate: [50, 'lock'] }, { length: 200 }]));
    const run = createSpeedRun(gated);
    Object.assign(run, { s: 60, v: -10 });
    steps(run, BACK, 2);
    expect(run.s).toBeGreaterThan(50);
  });
});

describe('turning round', () => {
  const stage = createSpeedStage(text, layOut(0, [{ length: 1200, checkpoint: [2, 'a'] }]));
  const at = (v: number) => Object.assign(createSpeedRun(stage), { s: 600, v });

  it('brakes, turns round and runs back at a full run while back is held', () => {
    const run = at(SPEED.run);
    steps(run, BACK, 3.5);
    expect(run.dir).toBe(-1);
    expect(run.v).toBeCloseTo(-SPEED.run, 0);
    // The camera has swung round behind it: up is on the way it now faces, and back turns it round again.
    steps(run, RUN, .3);
    expect(run.dir).toBe(-1); expect(run.v).toBeCloseTo(-SPEED.run, 0);
    steps(run, BACK, 3.5);
    expect(run.dir).toBe(1); expect(run.v).toBeCloseTo(SPEED.run, 0);
  });

  it('turns round in the air at once, not only on landing', () => {
    const run = Object.assign(at(SPEED.run), { mode: 'air' as const, y: 20, up: 0 });
    steps(run, BACK, .3);
    expect(run.mode).toBe('air');
    expect(run.dir).toBe(-1);
  });

  it('boosts, dashes and homes the way it faces', () => {
    const run = at(0);
    steps(run, BACK, .5);
    expect(run.dir).toBe(-1);
    steps(run, { ...RUN, boost: true }, 1);
    expect(run.v).toBeLessThan(-SPEED.run - 10);
    steps(run, RUN, 1);
    // A dash in the air with nothing to home on.
    steps(run, { ...RUN, jump: true }, 1 / 60); steps(run, RUN, .1); steps(run, { ...RUN, attack: true }, 1 / 60);
    expect(run.v).toBeLessThanOrEqual(-SPEED.airDash);
  });

  it("steers by the knight's own right once it faces back", () => {
    const run = at(0);
    steps(run, BACK, .5); steps(run, { ...RUN, x: 1 }, .5);
    expect(run.d).toBeLessThan(-1);
  });
});
