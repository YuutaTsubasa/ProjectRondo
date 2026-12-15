import { describe, expect, it } from 'vitest';
import { TOWN_SPEED_STAGES } from '../../../src/domain/speed/townStages';
import { SPEED, createSpeedRun, restartAt, stepSpeedRun, type SpeedEvent, type SpeedInput, type SpeedRun } from '../../../src/domain/speed/speedRun';
import { pilot } from '../../../src/domain/speed/speedPilot';
import { CITY_DECKS, CITY_LOTS, CITY_TERRACES, CITY_TOWERS, cityTerrainHeight, deckHeight, insideOutline } from '../../../src/domain/city/cityPlan';

function play(run: SpeedRun, input: (run: SpeedRun) => SpeedInput, seconds: number, fps = 60) {
  const events: { event: SpeedEvent; s: number }[] = [];
  for (let i = 0; i < seconds * fps && !run.finished; i++) {
    const s = Math.round(run.s);
    for (const event of stepSpeedRun(run, input(run), 1 / fps)) events.push({ event, s });
  }
  return events;
}
const trouble = (events: { event: SpeedEvent; s: number }[]) => events.filter(e => e.event === 'hurt' || e.event === 'fall');

/** What of the city stands in the way of a knight on the route at (x, z), feet at y. */
function blocked(x: number, z: number, y: number): string | null {
  const clear = y + .3, head = y + 2.4;
  const terrace = CITY_TERRACES.find(t => t.y > clear && insideOutline(x, z, t.outline));
  if (terrace) return `inside terrace ${terrace.id}`;
  const deck = CITY_DECKS.find(d => { const h = deckHeight(d, x, z); return h !== null && h > clear && (d.kind === 'solid' || h < head + .6); });
  if (deck) return `under deck ${deck.id}`;
  if (cityTerrainHeight(x, z) > clear) return 'inside the ground';
  const lot = CITY_LOTS.findIndex(l => l.y < head && l.y + l.height > clear && insideOutline(x, z, l.outline));
  if (lot >= 0) return `inside lot ${lot}`;
  const tower = CITY_TOWERS.find(t => Math.hypot(t.x - x, t.z - z) < t.half + .6 && t.base < head && t.top > clear);
  return tower ? `inside ${tower.id}` : null;
}

describe.each(TOWN_SPEED_STAGES.map(s => [s.id, s] as const))('town stage %s', (_id, stage) => {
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
  it('runs through the city without passing through any of it', () => {
    const problems: string[] = [];
    for (let s = 0; s <= stage.length; s++) {
      const road = stage.roadAt(s);
      if (!road) continue;
      const half = stage.side(s) ? 1 : road.half, y = stage.at(s).y;
      for (const d of [-half, 0, half]) {
        const p = stage.position(s, d, y), what = blocked(p.x, p.z, y);
        if (what) problems.push(`${s} m (${p.x.toFixed(1)}, ${p.z.toFixed(1)}, ${y.toFixed(1)}): ${what}`);
      }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  });
  it('holds the knight to the line in side-on stretches, and puts everything within reach', () => {
    const run = createSpeedRun(stage), side = stage.sides[0];
    Object.assign(run, { s: side.from + 4, y: stage.at(side.from + 4).y, d: 0, v: 20 });
    for (let i = 0; i < 60; i++) stepSpeedRun(run, { x: 1, y: 1, jump: false, attack: false, slide: false, boost: false }, 1 / 60);
    expect(Math.abs(run.d)).toBeLessThan(.01);
    for (const c of stage.coins) {
      expect(Math.abs(c.d)).toBeLessThanOrEqual(stage.laneHalf(c.s) - SPEED.edge);
      expect(stage.roadAt(c.s), `coin at ${c.s}`).toBeDefined();
    }
    // Crystals hang over gaps; everything else stands on the road.
    for (const o of [...stage.obstacles, ...stage.targets.filter(t => t.kind === 'guard'), ...stage.pads, ...stage.springs, ...stage.gates]) {
      expect(stage.roadAt(o.s), String(o.s)).toBeDefined();
    }
  });
});
