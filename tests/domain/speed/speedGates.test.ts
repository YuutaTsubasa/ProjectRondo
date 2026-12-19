import { describe, expect, it } from 'vitest';
import { GATE, createSpeedStage, gateFoot, layOut, type Gate } from '../../../src/domain/speed/speedStage';
import { SPEED, createSpeedRun, stepSpeedRun, type SpeedInput } from '../../../src/domain/speed/speedRun';
import { pilot } from '../../../src/domain/speed/speedPilot';

const RUN: SpeedInput = { x: 0, y: 1, jump: false, attack: false, slide: false, boost: false };
const text = { id: 'course', number: 'T', title: 't', subtitle: 't', description: 't', objective: 't', tip: 't', times: [60, 70, 80, 90] } as const;

describe('gates', () => {
  it('a drop gate is up, falls to slide height, stays there and rises on its clock', () => {
    const gate: Gate = { kind: 'drop', s: 0, half: 3, guards: [], phase: 0 };
    expect(gateFoot(gate, .5, new Set())).toBe(GATE.top);
    expect(gateFoot(gate, GATE.up + GATE.fall / 2, new Set())).toBeCloseTo((GATE.top + GATE.low) / 2);
    expect(gateFoot(gate, GATE.up + GATE.fall + .1, new Set())).toBe(GATE.low);
    const period = GATE.up + GATE.fall + GATE.down + GATE.rise;
    expect(gateFoot(gate, period + .5, new Set())).toBe(GATE.top);
    expect(gateFoot({ ...gate, phase: GATE.up + GATE.fall + .1 }, 0, new Set())).toBe(GATE.low);
    // Never so low that a slide would not go under it.
    expect(GATE.low).toBeGreaterThan(SPEED.slideHeight);
  });

  it('a lock gate waits for every guard it names, and lays out with its own piece\'s guards', () => {
    const layout = layOut(0, [{ length: 100, guards: [[10, 0]] }, { length: 100, guards: [[20, -1], [30, 1]], gate: [50, 'lock'] }, { length: 200 }]);
    const [gate] = layout.gates!;
    expect(gate).toMatchObject({ kind: 'lock', s: 150, guards: [1, 2] });
    expect(gateFoot(gate, 0, new Set([0, 1]))).toBe(0);
    expect(gateFoot(gate, 0, new Set([1, 2]))).toBe(GATE.top);
  });

  it('stops a knight that runs at a closed gate, without hurting', () => {
    const stage = createSpeedStage(text, layOut(0, [{ length: 100, checkpoint: [0, 'start'], guards: [[30, 2]], gate: [60, 'lock'] }, { length: 200 }]));
    const run = createSpeedRun(stage);
    for (let i = 0; i < 240; i++) stepSpeedRun(run, RUN, 1 / 60);
    expect(run.s).toBeCloseTo(59.4, 1);
    expect(run.hits).toBe(0);
    run.downTargets.add(0);
    for (let i = 0; i < 60; i++) stepSpeedRun(run, RUN, 1 / 60);
    expect(run.s).toBeGreaterThan(70);
  });

  it('the pilot beats a lock gate\'s guards and times a drop gate, at any frame rate', () => {
    const stage = createSpeedStage(text, layOut(0, [
      { length: 120, checkpoint: [0, 'start'], guards: [[30, -1.5], [50, 1.5], [70, 0]], gate: [90, 'lock'] },
      { length: 60, gate: [30, 'drop', GATE.up] }, { length: 200 },
    ]));
    for (const fps of [30, 60, 144]) {
      const run = createSpeedRun(stage);
      let slowest = Infinity;
      for (let i = 0; i < fps * 30 && !run.finished; i++) {
        stepSpeedRun(run, pilot(run), 1 / fps);
        if (run.s > 140 && run.s < 151) slowest = Math.min(slowest, run.v);
      }
      expect(slowest, `${fps} fps`).toBeGreaterThan(20);
      expect([run.finished, run.hits, run.falls], `${fps} fps`).toEqual([true, 0, 0]);
    }
  });
});
