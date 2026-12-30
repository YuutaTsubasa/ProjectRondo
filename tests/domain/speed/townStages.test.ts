import { describe, expect, it } from 'vitest';
import { CITY_DREAM } from '../../../src/domain/speed/townStages';
import { FOREST_DREAM } from '../../../src/domain/speed/forestStage';
import { VOLCANO_DREAM } from '../../../src/domain/speed/volcanoStage';
import { TOWN_SPEED_STAGES } from '../../../src/domain/speed/speedStages';
import { SPEED, createSpeedRun, homingTarget, restartAt, skipRoom, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';
import { pilot } from '../../../src/domain/speed/speedPilot';
import { DREAM_ROOMS, startState } from '../../../src/domain/puzzle/pushRoom';
import { walkThrough } from '../puzzle/walkRoom';

/** Seconds a knight who knows the rooms takes in each. */
const QUICK_ROOM = 15;
/** Plays the road; in a room the knight is taken to have solved it in `room` seconds. */
function play(run: SpeedRun, input: (run: SpeedRun) => SpeedInput, seconds: number, fps = 60, room = QUICK_ROOM) {
  const events: { event: SpeedEvent; s: number }[] = [];
  for (let i = 0; i < seconds * fps && !run.finished; i++) {
    const s = Math.round(run.s);
    for (const event of stepSpeedRun(run, input(run), 1 / fps)) events.push({ event, s });
    if (run.room !== null) skipRoom(run, room);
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
  });
  it('keeps its parts out of each other\'s way, but for the climb round its tower', () => {
    // The first and last turns stand on the way in and out, a lap or more below or above them. A knight's jump and its own
    // height come to under 5 m.
    const [from, to] = stage.circled!;
    for (let a = 0; a < stage.length; a += 10) for (let b = a + 80; b < stage.length; b += 10) {
      if (a >= from && b <= to) continue;
      const p = stage.at(a), q = stage.at(b);
      if (Math.hypot(p.x - q.x, p.z - q.z) < 30) expect(Math.abs(p.y - q.y), `${a} and ${b}`).toBeGreaterThan(6);
    }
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
  it('rides a rail back when the knight comes down on it facing back', () => {
    const rail = stage.rails[0], s = (rail.from + rail.to) / 2, run = createSpeedRun(stage);
    Object.assign(run, { s, d: rail.d, y: stage.at(s).y + .02, mode: 'air', up: -5, v: -5, dir: -1, railCool: 0 });
    stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.mode).toBe('rail');
    expect(run.v).toBeLessThanOrEqual(-SPEED.railMin);
    for (let i = 0; i < 600 && run.mode === 'rail'; i++) stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.mode).toBe('air');
    expect(run.s).toBeLessThanOrEqual(rail.from + 1);
  });
  it('homes onto a spring, which throws the knight on', () => {
    const spring = stage.springs[0], s = spring.s - 8, run = createSpeedRun(stage);
    Object.assign(run, { s, d: 0, y: stage.at(spring.s).y + 4, mode: 'air', up: 0, v: 10, dir: 1 });
    expect(homingTarget(run)).toBe(stage.targets.length);
    const events: SpeedEvent[] = [];
    events.push(...stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: true, slide: false, boost: false }, 1 / 60));
    for (let i = 0; i < 120 && !events.includes('spring'); i++) events.push(...stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: false, slide: false, boost: false }, 1 / 60));
    expect(events).toContain('spring');
    expect(run.up).toBeGreaterThan(0);
  });
  it('leads no line of coins into a pillar or spikes', () => {
    for (const c of stage.coins) for (const o of stage.obstacles) {
      const ahead = o.s - c.s;
      if (o.kind === 'pillar' || o.kind === 'spike') expect(ahead > 0 && ahead < 12 && Math.abs(o.d - c.d) < o.half + .8, `coin at ${c.s}`).toBe(false);
    }
  });
  it('homes back the way the knight faces', () => {
    const run = createSpeedRun(stage), guard = stage.targets.findIndex(t => t.kind === 'guard'), t = stage.targets[guard];
    Object.assign(run, { s: t.s + 8, d: t.d, y: stage.at(t.s + 8).y + 2, mode: 'air', up: 0, v: -10, dir: -1 });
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

describe('the white city\'s dream', () => {
  const stage = CITY_DREAM;
  it('goes through the city\'s streets, harbour, cliffs and tower', () => {
    expect(stage.scenes?.map(([, scene]) => scene)).toEqual(['street', 'harbour', 'cliff', 'tower', 'street']);
  });
  it('walks into each room on the road in turn, solved with the stick, and runs on out of its exit', () => {
    expect(stage.doors.map(d => d.room.plan.name)).toEqual(DREAM_ROOMS.map(r => r.name));
    const run = createSpeedRun(stage), rooms: number[] = [];
    for (let i = 0; i < 400 * 60 && !run.finished; i++) {
      const events = stepSpeedRun(run, pilot(run), 1 / 60);
      if (!events.includes('room')) continue;
      const n = run.room!, door = stage.doors[n], end = door.s + door.length;
      // The road runs straight into the entrance and on from the exit, with no road in between.
      expect([stage.roadAt(door.s - 1), stage.roadAt(end + 1), stage.roadAt(door.s + door.length / 2)].map(Boolean)).toEqual([true, true, false]);
      expect(Math.abs(run.s - door.s)).toBeLessThan(2);
      expect(run.v).toBe(0);
      const time = run.time;
      walkThrough(run);
      expect(run.room).toBeNull();
      expect(run.time).toBeGreaterThan(time + 1);
      expect(run.s).toBeGreaterThan(end);
      expect(run.dir).toBe(1);
      rooms.push(n);
      // Past it, a checkpoint: a fall further on does not send the knight back through the room.
      expect(stage.checkpoints.find(c => c.s > door.s)!.s - end).toBeLessThan(3);
    }
    expect(run.finished).toBe(true);
    expect(rooms).toEqual([0, 1, 2, 3]);
  });
  it('lets a knight running back walk into a room by its exit once it is open, and holds it outside while shut', () => {
    const door = stage.doors[0], end = door.s + door.length, run = createSpeedRun(stage);
    Object.assign(run, { s: end + 6, y: stage.at(end + 6).y, dir: -1, v: -10 });
    for (let i = 0; i < 60; i++) stepSpeedRun(run, { x: 0, y: 1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.room).toBeNull();
    expect(run.s).toBeGreaterThan(end);
    // Solved: the block stands on the plate.
    const room = door.room, plate = [...room.marks].find(([, ch]) => ch === 'P')![0].split(',').map(Number) as [number, number];
    run.roomStates[0] = { ...startState(room), blocks: [plate] };
    for (let i = 0; i < 60 && run.room === null; i++) stepSpeedRun(run, { x: 0, y: 1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.room).toBe(0);
    expect(run.walker!.view).toBe(-1);
  });
  it('boosts in a room on the same energy as on the road', () => {
    const door = stage.doors[0], run = createSpeedRun(stage);
    Object.assign(run, { s: door.s - 3, y: stage.at(door.s - 3).y, v: 20 });
    for (let i = 0; i < 60 && run.room === null; i++) stepSpeedRun(run, { x: 0, y: 1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.room).toBe(0);
    const events = stepSpeedRun(run, { x: 0, y: 0, jump: false, attack: false, slide: false, boost: true }, 1 / 60);
    expect(events).toContain('boost');
    expect(run.boosting).toBe(true);
    expect(run.energy).toBeLessThan(1);
  });
});

describe('the forest\'s dream', () => {
  const stage = FOREST_DREAM;
  it('is longer than the city\'s and goes through its six acts', () => {
    expect(stage.length).toBeGreaterThan(CITY_DREAM.length);
    expect(stage.scenes?.map(([, scene]) => scene)).toEqual(['grove', 'hollow', 'lake', 'canopy', 'great-tree', 'crown']);
  });
  it.each(['蕈之谷', '大蕈傘'])('carries the knight from mushroom to mushroom at %s whatever the stick and the boost do', label => {
    const from = stage.checkpoints.findIndex(c => c.label === label), hops = stage.springs.filter(p => p.guided && p.s > stage.checkpoints[from].s && p.s < stage.checkpoints[from].s + 200);
    expect(hops.length).toBeGreaterThanOrEqual(3);
    for (const input of [{ x: 0, y: 1, boost: true }, { x: 0, y: 1, boost: false }, { x: 0, y: 0, boost: false }, { x: 1, y: 1, boost: true }]) {
      const run = createSpeedRun(stage), events: SpeedEvent[] = [];
      Object.assign(run, { s: hops[0].s - 6, y: stage.at(hops[0].s - 6).y, v: 20 });
      for (let i = 0; i < 60 * 8 && run.s < hops.at(-1)!.s + 24 && !run.falls; i++) {
        // On the cap the stick runs on, so that the test is of the flight.
        events.push(...stepSpeedRun(run, { jump: false, attack: false, slide: false, ...input, y: run.mode === 'ground' ? 1 : input.y }, 1 / 60));
      }
      expect([events.filter(e => e === 'spring').length, run.falls], JSON.stringify(input)).toEqual([hops.length, 0]);
    }
  });
  it('lets go of the knight when the stick is held back', () => {
    const hop = stage.springs.find(p => p.guided)!, run = createSpeedRun(stage);
    Object.assign(run, { s: hop.s - 1, y: stage.at(hop.s - 1).y, v: 20 });
    stepSpeedRun(run, { x: 0, y: 1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.guided).toBe(true);
    for (let i = 0; i < 12; i++) stepSpeedRun(run, { x: 0, y: -1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(run.guided).toBe(false);
    expect(run.v).toBeLessThan(hop.forward);
  });
});

describe('the volcano\'s dream', () => {
  const stage = VOLCANO_DREAM, still = { x: 0, y: 0, jump: false, attack: false, slide: false, boost: false };
  const enter = (surge: number) => { const run = createSpeedRun(stage), { from } = stage.surges[surge]; Object.assign(run, { s: from + 1, y: stage.at(from + 1).y, v: 20, checkpoint: stage.checkpoints.findLastIndex(c => c.s <= from) }); return run; };
  it('is longer than the city\'s and goes through its six acts', () => {
    expect(stage.length).toBeGreaterThan(CITY_DREAM.length);
    expect(stage.scenes?.map(([, scene]) => scene)).toEqual(['spa', 'terrace', 'river', 'cave', 'crater', 'rim']);
  });
  it('brings lava on through the cave and up the crater, and nowhere else', () => {
    const at = (scene: string) => stage.scenes!.find(([, name]) => name === scene)![0];
    expect(stage.surges).toHaveLength(2);
    expect(stage.surges[0].from).toBeGreaterThan(at('cave')); expect(stage.surges[0].to).toBe(at('crater'));
    expect(stage.surges[1].from).toBeGreaterThan(at('crater')); expect(stage.surges[1].to).toBeLessThan(at('rim'));
  });
  it('starts each chase just past a checkpoint, with the lava behind it', () => {
    for (const surge of stage.surges) {
      const back = stage.checkpoints.findLast(c => c.s <= surge.from)!;
      expect(surge.from - back.s).toBeLessThan(80);
    }
  });
  it.each([0, 1])('sends a knight who stands still in chase %i back to a checkpoint once the lava reaches it', surge => {
    const run = enter(surge), { speed, lead } = stage.surges[surge];
    let seconds = 0;
    for (; seconds < 20 && !run.falls; seconds += 1 / 60) stepSpeedRun(run, still, 1 / 60);
    expect(run.falls).toBe(1);
    expect(seconds).toBeGreaterThan(lead / speed);
    expect(run.s).toBe(stage.checkpoints[run.checkpoint].s);
    expect(run.lava).toBeNull();
  });
  it('gives a restart inside a chase the whole lead again', () => {
    const inside = stage.checkpoints.findIndex(c => c.label === '洞中天光'), run = enter(0);
    restartAt(run, inside); stepSpeedRun(run, still, 1 / 60);
    expect(run.s - run.lava!.front).toBeCloseTo(stage.surges[0].lead, 0);
  });
  it('keeps the lava no further back than its lead, however fast the knight is, and lets a stumble pass', () => {
    const run = enter(0), { lead } = stage.surges[0];
    let stumbled = false;
    for (let i = 0; i < 60 * 60 && run.s < stage.surges[0].to && !run.falls; i++) {
      if (!stumbled && run.s > stage.surges[0].from + 150) { stumbled = true; run.v = SPEED.hurt; run.boosting = false; }
      stepSpeedRun(run, pilot(run, false), 1 / 60);
      if (run.lava) expect(run.s - run.lava.front).toBeLessThanOrEqual(lead + 1e-6);
    }
    expect([stumbled, run.falls]).toEqual([true, 0]);
  });
  it('stops the lava at the end of the chase, and leaves the knight alone past it', () => {
    const run = enter(0), { to } = stage.surges[0];
    Object.assign(run, { s: to - 2, y: stage.at(to - 2).y, v: 30 });
    for (let i = 0; i < 60 * 12; i++) stepSpeedRun(run, run.s < to + 6 ? { ...still, y: 1 } : still, 1 / 60);
    expect(run.falls).toBe(0);
    expect(run.lava!.front).toBeLessThanOrEqual(to);
  });
});
