import { describe, expect, it } from 'vitest';
import { OUTDOOR_SPEED_STAGES, SPEED_STAGES, getSpeedStage } from '../../../src/domain/speed/speedStages';
import { OUTDOOR_COURSE_IDS, createSpeedStage, layOut } from '../../../src/domain/speed/speedStage';

describe('the outdoor courses', () => {
  it('are five, in their own world, three on the meadow and two on the coast', () => {
    expect(OUTDOOR_SPEED_STAGES.map(s => s.id)).toEqual([...OUTDOOR_COURSE_IDS]);
    expect(OUTDOOR_SPEED_STAGES.map(s => s.theme)).toEqual(['meadow', 'meadow', 'meadow', 'coast', 'coast']);
    expect(new Set(OUTDOOR_SPEED_STAGES.map(s => s.subtitle)).size).toBe(1);
    expect(OUTDOOR_SPEED_STAGES[0].subtitle).not.toBe(SPEED_STAGES[0].subtitle);
    expect(new Set([...SPEED_STAGES, ...OUTDOOR_SPEED_STAGES].map(s => s.title)).size).toBe(10);
    for (const id of OUTDOOR_COURSE_IDS) expect(getSpeedStage(id).id).toBe(id);
  });

  it.each(OUTDOOR_SPEED_STAGES.map(s => [s.id, s] as const))('%s uses every kind of thing a course can have', (_id, stage) => {
    const kinds = new Set(stage.obstacles.map(o => o.kind));
    for (const kind of ['pillar', 'low', 'high', 'spike'] as const) expect(kinds.has(kind), kind).toBe(true);
    expect(stage.obstacles.some(o => o.sweep)).toBe(true);
    expect(stage.targets.some(t => t.kind === 'guard') && stage.targets.some(t => t.kind === 'crystal')).toBe(true);
    expect([stage.springs.length, stage.pads.length, stage.rails.length].every(n => n > 0)).toBe(true);
    expect(stage.roads.length).toBeGreaterThan(3);
    expect(stage.coins.length).toBeGreaterThan(100);
  });

  it.each(OUTDOOR_SPEED_STAGES.map(s => [s.id, s] as const))('%s runs on, with its checkpoints in order on the road', (_id, stage) => {
    // The route only goes forwards: each metre along it moves the same metre over the ground.
    for (let s = 0; s < stage.length; s += 5) {
      const p = stage.at(s), q = stage.at(s + 1);
      expect(Math.hypot(q.x - p.x, q.z - p.z), `at ${s}`).toBeCloseTo(1, 1);
    }
    expect(stage.checkpoints[0].s).toBeLessThan(10);
    stage.checkpoints.slice(1).forEach((c, i) => expect(c.s, c.label).toBeGreaterThan(stage.checkpoints[i].s + 100));
    for (const c of stage.checkpoints) expect(stage.roadAt(c.s), c.label).toBeDefined();
    expect(stage.checkpoints.at(-1)!.s).toBeLessThan(stage.goal);
    expect(stage.roadAt(stage.goal)).toBe(stage.roads.at(-1));
    expect([stage.title, stage.description, stage.objective, stage.tip].every(text => /[一-鿿]/.test(text))).toBe(true);
    expect([...stage.times]).toEqual([...stage.times].sort((a, b) => a - b));
  });

  it.each(OUTDOOR_SPEED_STAGES.map(s => [s.id, s] as const))('%s never comes back near itself, so the ground under it is one surface', (_id, stage) => {
    for (let a = 0; a < stage.length; a += 10) for (let b = a + 100; b < stage.length; b += 10) {
      const p = stage.at(a), q = stage.at(b);
      expect(Math.hypot(p.x - q.x, p.z - q.z), `${a} and ${b}`).toBeGreaterThan(80);
    }
  });

  it('start gentle and build to the longest and busiest', () => {
    const [first, , , , last] = OUTDOOR_SPEED_STAGES, busy = (s: typeof first) => s.obstacles.length + s.targets.length;
    expect(Math.min(...OUTDOOR_SPEED_STAGES.map(s => s.times[0]))).toBe(first.times[0]);
    expect(Math.max(...OUTDOOR_SPEED_STAGES.map(s => s.length))).toBe(last.length);
    expect(Math.min(...OUTDOOR_SPEED_STAGES.map(busy))).toBe(busy(first));
    expect(Math.max(...OUTDOOR_SPEED_STAGES.map(busy))).toBe(busy(last));
    expect(first.roads[0].half).toBeGreaterThan(7);
  });
});

describe('the city courses', () => {
  it('stay in the city when no theme is given', () => {
    expect(SPEED_STAGES.map(s => s.theme)).toEqual(SPEED_STAGES.map(() => 'city'));
    const text = { id: 'course', number: '01', title: 't', subtitle: 's', description: 'd', objective: 'o', tip: 't', times: [1, 2, 3, 4] } as const;
    const layout = layOut(40, [{ length: 200 }]);
    expect(createSpeedStage(text, layout).theme).toBe('city');
    expect(createSpeedStage({ ...text, theme: 'coast' }, layout).theme).toBe('coast');
  });
});
