import { describe, expect, it } from 'vitest';
import { TOWN_SPEED_STAGES } from '../../../src/domain/speed/townStages';
import { NO_INPUT, SPEED, createSpeedRun, restartAt, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';
import { BELL_WAIT, GATE, WAVE_SPEED, gateFoot } from '../../../src/domain/speed/speedStage';
import { pilot } from '../../../src/domain/speed/speedPilot';

function play(run: SpeedRun, input: (run: SpeedRun) => SpeedInput, seconds: number, fps = 60) {
  const events: { event: SpeedEvent; s: number }[] = [];
  for (let i = 0; i < seconds * fps && !run.finished; i++) {
    const s = Math.round(run.s);
    for (const event of stepSpeedRun(run, input(run), 1 / fps)) events.push({ event, s });
  }
  return events;
}
const trouble = (events: { event: SpeedEvent; s: number }[]) => events.filter(e => e.event === 'hurt' || e.event === 'fall');

describe.each(TOWN_SPEED_STAGES.map(s => [s.id, s] as const))('dream stage %s', (_id, stage) => {
  it.each([30, 60, 144])('can be run clean at %i fps', fps => {
    const run = createSpeedRun(stage), events = play(run, r => pilot(r), 200, fps);
    expect(trouble(events)).toEqual([]);
    expect(run.finished).toBe(true);
    expect(run.time).toBeLessThan(stage.times[0]);
  });
  it('can be climbed without the boost', () => {
    const run = createSpeedRun(stage), events = play(run, r => pilot(r, false), 240);
    expect(trouble(events)).toEqual([]);
    expect(run.finished).toBe(true); expect(run.time).toBeLessThan(stage.times[2]);
  });
  it('leads on to the goal from every checkpoint, even with no energy', () => {
    stage.checkpoints.forEach(({ s, label }, i) => {
      expect(stage.roadAt(s), label).toBeDefined();
      const run = createSpeedRun(stage); run.energy = 0; restartAt(run, i);
      play(run, r => pilot(r), 200);
      expect([run.finished, run.falls], label).toEqual([true, 0]);
    });
  });
  it('keeps each lap of the tower clear of the one below it', () => {
    const [from, to] = stage.circled!;
    for (let s = from; s + 150 <= to; s += 5) {
      const here = stage.at(s), above = stage.at(s + 150);
      expect(Math.hypot(above.x - here.x, above.z - here.z), String(s)).toBeLessThan(2);
      expect(above.y - here.y, String(s)).toBeGreaterThan(10);
    }
  });
  it('is long enough to be a main stage', () => {
    expect(stage.length).toBeGreaterThan(3000);
    expect(stage.scenes?.map(([, scene]) => scene)).toEqual(['street', 'harbour', 'cliff', 'tower', 'street']);
  });
  it('holds the knight to the line in side-on stretches, and puts everything within reach', () => {
    const run = createSpeedRun(stage), side = stage.sides[0];
    Object.assign(run, { s: side.from + 4, y: stage.at(side.from + 4).y, d: 0, v: 20 });
    for (let i = 0; i < 60; i++) stepSpeedRun(run, { x: 1, y: 1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(Math.abs(run.d)).toBeLessThan(.01);
    const underfoot = (s: number) => stage.roadAt(s) ?? stage.rails.find(r => s >= r.from && s <= r.to);
    for (const c of stage.coins) {
      expect(Math.abs(c.d)).toBeLessThanOrEqual(stage.laneHalf(c.s) - SPEED.edge);
      expect(underfoot(c.s), `coin at ${c.s}`).toBeDefined();
    }
    // Crystals hang over gaps; spikes stand on rails; everything else stands on the road.
    for (const o of stage.obstacles.filter(o => o.kind === 'spike')) expect(underfoot(o.s), String(o.s)).toBeDefined();
    for (const o of [...stage.obstacles.filter(o => o.kind !== 'spike'), ...stage.targets.filter(t => t.kind === 'guard'), ...stage.pads, ...stage.springs, ...stage.gates]) {
      expect(stage.roadAt(o.s), String(o.s)).toBeDefined();
    }
  });
  it('explains each kind of gate before the first of it', () => {
    for (const kind of ['lock', 'drop', 'wave', 'bell'] as const) {
      const first = Math.min(...stage.gates.filter(g => g.kind === kind).map(g => g.s)), hint = stage.hints.find(h => h.move === kind);
      expect(hint, kind).toBeDefined();
      expect(hint!.s).toBeLessThan(first - 50);
    }
  });
  /** From the checkpoint named, until past `s` or `seconds` later: how long it took, and whether anything went wrong. */
  const from = (label: string, until: number, input: (run: SpeedRun) => SpeedInput, clock = 0, seconds = 30) => {
    const run = createSpeedRun(stage); restartAt(run, stage.checkpoints.findIndex(c => c.label === label)); run.clock = clock;
    const events: SpeedEvent[] = [];
    let stops = 0;
    for (let i = 0; i < seconds * 60 && run.s < until; i++) {
      const moving = run.v > 0;
      events.push(...stepSpeedRun(run, input(run), 1 / 60));
      if (moving && run.v <= 0) stops++;
    }
    return { run, seconds: run.clock - clock, stops, trouble: events.filter(e => e === 'hurt' || e === 'fall') };
  };
  it('rises its wave gates one after another, so that setting off with the first runs through them all', () => {
    const wave = stage.gates.filter(g => g.kind === 'wave'), down = new Set<number>();
    expect(wave.length).toBeGreaterThan(2);
    for (const t of [0, 1.3, 2.2, 2.9, 4]) for (const g of wave) expect(gateFoot(g, t + (g.s - wave[0].s) / WAVE_SPEED, down)).toBeCloseTo(gateFoot(wave[0], t, down));
    // Shut, they reach the road: no slide gets under them.
    expect(Math.min(...Array.from({ length: 90 }, (_, i) => gateFoot(wave[0], i / 20, down)))).toBe(0);
    // Whenever in the gates' clock the knight comes to them, it gets through untouched: in one go, or after a wait at the
    // first that is never more than one turn of the clock.
    const tries = Array.from({ length: 9 }, (_, i) => from('落閘街', wave.at(-1)!.s + 5, r => pilot(r), i / 2));
    for (const through of tries) expect([through.run.s > wave.at(-1)!.s, through.trouble]).toEqual([true, []]);
    const best = Math.min(...tries.map(t => t.seconds));
    expect(tries.find(t => t.seconds === best)!.stops).toBe(0);
    expect(Math.max(...tries.map(t => t.seconds)) - best).toBeLessThan(GATE.up + GATE.fall + GATE.down + GATE.rise);
  });
  it('opens its bell gate to the bells rung in one chain, or by itself to one who waits at it', () => {
    const gate = stage.gates.find(g => g.kind === 'bell')!, bells = gate.guards.map(i => stage.targets[i]);
    expect(bells.map(b => b.kind)).toEqual(['bell', 'bell', 'bell']);
    // Each hangs higher than the last.
    expect(bells.map(b => b.y)).toEqual([...bells.map(b => b.y)].sort((a, b) => a - b));
    const rung = from('鐘廊', gate.s + 5, r => pilot(r)), waited = from('鐘廊', gate.s + 5, () => ({ ...NO_INPUT, y: 1 }));
    expect(gate.guards.every(i => rung.run.downTargets.has(i))).toBe(true);
    expect([rung.stops, rung.trouble]).toEqual([0, []]);
    // Running on without a jump, the gate holds the knight and then gives way.
    expect(waited.run.s).toBeGreaterThan(gate.s);
    expect(waited.seconds - rung.seconds).toBeGreaterThan(BELL_WAIT - .5);
  });
});
