import { describe, expect, it } from 'vitest';
import { TOWN_SPEED_STAGES } from '../../../src/domain/speed/townStages';
import { SPEED, createSpeedRun, leaveRoom, restartAt, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';
import { pilot } from '../../../src/domain/speed/speedPilot';
import { DREAM_ROOMS } from '../../../src/domain/puzzle/pushRoom';

/** Seconds a knight who knows the rooms takes in each. */
const QUICK_ROOM = 15;
/** Plays the road; at a room's door the knight is taken to have solved it in `room` seconds. */
function play(run: SpeedRun, input: (run: SpeedRun) => SpeedInput, seconds: number, fps = 60, room = QUICK_ROOM) {
  const events: { event: SpeedEvent; s: number }[] = [];
  for (let i = 0; i < seconds * fps && !run.finished; i++) {
    const s = Math.round(run.s);
    for (const event of stepSpeedRun(run, input(run), 1 / fps)) events.push({ event, s });
    if (run.room !== null) leaveRoom(run, room);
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
  it('stops at each room door in turn, waits there, and runs on once the room is left', () => {
    expect(stage.doors.map(d => d.room)).toEqual(DREAM_ROOMS.map((_, i) => i));
    const run = createSpeedRun(stage), rooms: number[] = [];
    for (let i = 0; i < 200 * 60 && !run.finished; i++) {
      const events = stepSpeedRun(run, pilot(run), 1 / 60);
      if (!events.includes('room')) continue;
      const door = stage.doors[run.room!], { s, time } = run;
      expect(stage.roadAt(door.s), String(door.s)).toBeDefined();
      expect(Math.abs(s - door.s)).toBeLessThan(1);
      // The road waits while the room is played.
      for (let j = 0; j < 60; j++) expect(stepSpeedRun(run, pilot(run), 1 / 60)).toEqual([]);
      expect([run.s, run.time]).toEqual([s, time]);
      rooms.push(run.room!); leaveRoom(run, 40);
      expect(run.time).toBeCloseTo(time + 40);
      // Past its door, a checkpoint: a fall further on does not send the knight through the room again.
      const after = stage.checkpoints.find(c => c.s > door.s)!;
      expect(after.s - door.s).toBeLessThan(1.5);
    }
    expect(run.finished).toBe(true);
    expect(rooms).toEqual([0, 1, 2, 3]);
  });
  it('homes back the way the knight is running', () => {
    const run = createSpeedRun(stage), guard = stage.targets.findIndex(t => t.kind === 'guard'), t = stage.targets[guard];
    Object.assign(run, { s: t.s + 8, d: t.d, y: stage.at(t.s + 8).y + 2, mode: 'air', up: 0, v: -10 });
    stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: true, slide: false, boost: false }, 1 / 60);
    expect(run.target).toBe(guard);
    for (let i = 0; i < 60 && !run.downTargets.has(guard); i++) stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.downTargets.has(guard)).toBe(true);
    expect(run.v).toBeLessThan(0);
  });
  it('explains each kind of gate before the first of it', () => {
    for (const kind of ['lock', 'drop'] as const) {
      const first = Math.min(...stage.gates.filter(g => g.kind === kind).map(g => g.s)), hint = stage.hints.find(h => h.move === kind);
      expect(hint, kind).toBeDefined();
      expect(hint!.s).toBeLessThan(first - 50);
    }
  });
});
