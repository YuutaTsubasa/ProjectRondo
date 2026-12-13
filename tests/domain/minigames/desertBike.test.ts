import { describe, expect, it } from 'vitest';
import { TOWNS, continentHeight, nearestRoad } from '../../../src/domain/continent/continent';
import { townLots } from '../../../src/domain/continent/towns';
import {
  BIKE, DESERT_COURSE, LAP, RACE_LENGTH, bikeResult, courseFrame, coursePoint, createBikeRace, freeWidth, lapOf, onDesertCourse, planLine, steerToward, stepBikeRace,
  type BikeEvent, type BikeInput, type BikeState,
} from '../../../src/domain/minigames/desertBike';

const DT = 1 / 60;
/** Races until the result is in or `limit` seconds pass, `bot` riding your bike. */
function race(seed: number, bot: (s: BikeState) => BikeInput, limit = 200) {
  const s = createBikeRace(seed), events: BikeEvent[] = [];
  for (let t = 0; t < limit && s.phase !== 'over'; t += DT) { stepBikeRace(s, bot(s), DT); events.push(...s.events); }
  return { s, events };
}
/** Never touches the bars. */
const straight = (): BikeInput => ({ steer: 0, brake: false });
/** Looks well ahead, steers round every hazard and onto boosts and ramps. */
const rider = (s: BikeState): BikeInput => { const you = s.riders[0]; you.aim = planLine(s, 0, 42, { boost: 6 }); return { steer: steerToward(you, you.aim), brake: false }; };
const oasis = TOWNS.find(t => t.id === 'oasis')!;

describe('desert bike: the circuit', () => {
  it('is a closed ring round the town, out past its houses and palms, about 0.77 km a lap', () => {
    expect(LAP).toBeGreaterThan(740); expect(LAP).toBeLessThan(800);
    const a = courseFrame(0), b = courseFrame(LAP);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(.01);
    for (const s of [0, 200, 500]) { const p = coursePoint(s, BIKE.halfWidth - .2); expect(onDesertCourse(p.x, p.z)).toBe(true); }
    expect(onDesertCourse(oasis.x, oasis.z + 100)).toBe(false);
    for (let s = 0; s < LAP; s += 2) for (const l of [-BIKE.halfWidth - 1, BIKE.halfWidth + 1]) {
      const p = coursePoint(s, l), d = Math.hypot(p.x - oasis.x, p.z - oasis.z);
      // Palms grow out to 1.25 of the radius (112.5 m); the outer ring of houses ends near 78 m.
      expect(d).toBeGreaterThan(114);
      for (const lot of townLots(oasis)) expect(Math.hypot(p.x - lot.x, p.z - lot.z)).toBeGreaterThan(8);
    }
  });

  it('bends right all the way round, the inside on the rider\'s right towards the town', () => {
    for (let s = 0; s < LAP; s += 10) {
      const c = courseFrame(s), inside = coursePoint(s, 3);
      expect(c.bend).toBeGreaterThan(0);
      expect(Math.hypot(inside.x - oasis.x, inside.z - oasis.z)).toBeLessThan(Math.hypot(c.x - oasis.x, c.z - oasis.z));
    }
  });

  it('runs over ground a bike can ride: no wall up or down, nor across', () => {
    let along = 0, across = 0;
    for (let s = 0; s < LAP; s += 1) {
      const c = courseFrame(s), y = continentHeight(c.x, c.z), n = courseFrame(s + 1);
      along = Math.max(along, Math.abs(continentHeight(n.x, n.z) - y));
      const i = coursePoint(s, BIKE.halfWidth), o = coursePoint(s, -BIKE.halfWidth);
      across = Math.max(across, Math.abs(continentHeight(i.x, i.z) - continentHeight(o.x, o.z)) / (2 * BIKE.halfWidth));
    }
    expect(along).toBeLessThan(.3); expect(across).toBeLessThan(.5);
  });

  it('keeps a road draped 0.1 m over 1 m ground samples clear of a 2.5 m terrain grid', () => {
    // The arena samples the ground every metre along and across the course and lifts the road 0.1 m; the terrain
    // is a 2.5 m grid, here read bilinearly (near enough its triangles). Neither may poke through the other.
    const ROW = LAP / Math.ceil(LAP), SPAN = BIKE.halfWidth + 3, g = 2.5;
    const sample = (i: number, j: number) => { const p = coursePoint(i * ROW, j - SPAN); return continentHeight(p.x, p.z); };
    const road = (s: number, l: number) => {
      const i = Math.floor(s / ROW), j = Math.floor(l + SPAN), fu = s / ROW - i, fv = l + SPAN - j;
      return (sample(i, j) * (1 - fv) + sample(i, j + 1) * fv) * (1 - fu) + (sample(i + 1, j) * (1 - fv) + sample(i + 1, j + 1) * fv) * fu;
    };
    const terrain = (x: number, z: number) => {
      const i = Math.floor(x / g), j = Math.floor(z / g), fx = x / g - i, fz = z / g - j, h = (a: number, b: number) => continentHeight(a * g, b * g);
      return (h(i, j) * (1 - fx) + h(i + 1, j) * fx) * (1 - fz) + (h(i, j + 1) * (1 - fx) + h(i + 1, j + 1) * fx) * fz;
    };
    for (let s = .37; s < LAP - 2; s += 1.9) for (let l = -BIKE.halfWidth - .6; l <= BIKE.halfWidth + .6; l += .9) {
      const p = coursePoint(s, l);
      expect(terrain(p.x, p.z) - road(s, l), `at ${s.toFixed(1)}, ${l.toFixed(1)}`).toBeLessThan(.08);
    }
  });

  it('never blocks the whole road at any point', () => {
    for (let s = 0; s < LAP; s += .25) expect(freeWidth(DESERT_COURSE, s), `at ${s} m`).toBeGreaterThanOrEqual(1.2);
  });

  it('keeps hazards off the start and the road crossings, and has boosts and ramps on every lap', () => {
    for (const t of DESERT_COURSE) {
      expect(t.s).toBeGreaterThan(40);
      const p = coursePoint(t.s, t.l);
      expect(nearestRoad(p.x, p.z).distance).toBeGreaterThan(6);
    }
    expect(DESERT_COURSE.filter(t => t.kind === 'boost').length).toBeGreaterThanOrEqual(2);
    expect(DESERT_COURSE.filter(t => t.kind === 'ramp').length).toBeGreaterThanOrEqual(1);
    expect(DESERT_COURSE.filter(t => t.kind === 'cactus' || t.kind === 'rock').length).toBeGreaterThanOrEqual(10);
  });
});

describe('desert bike: the race', () => {
  it('counts down 3, 2, 1 and only then lets the bikes go', () => {
    const s = createBikeRace(1), calls: string[] = [], counts: number[] = [];
    for (let t = 0; t < BIKE.countdown + .2; t += DT) {
      stepBikeRace(s, { steer: 0, brake: false }, DT);
      if (s.events.includes('count')) counts.push(t);
      const call = s.call?.text;
      if (call && calls.at(-1) !== call) calls.push(call);
      if (s.phase === 'count') expect(s.riders.every(r => r.speed === 0)).toBe(true);
    }
    expect(calls.slice(0, 4)).toEqual(['3', '2', '1', 'GO!']);
    expect(counts).toHaveLength(3);
    expect(s.phase).toBe('race');
  });

  it('lets a rider who steers round hazards and takes boosts finish cleanly, and mostly win', () => {
    let wins = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { s, events } = race(seed, rider), you = s.riders[0], result = bikeResult(s)!;
      expect(s.phase, `seed ${seed}`).toBe('over');
      expect(you.finished, `seed ${seed}`).not.toBeNull();
      expect(you.crashes, `seed ${seed}`).toBe(0);
      expect(events.filter(e => e === 'boost').length).toBeGreaterThanOrEqual(BIKE.laps);
      expect(you.finished!).toBeGreaterThan(50); expect(you.finished!).toBeLessThan(70);
      if (s.place === 1) wins++;
      expect(['S', 'A', 'B']).toContain(result.grade);
    }
    expect(wins).toBeGreaterThanOrEqual(6);
  });

  it('crashes a rider who never steers, who places worse', () => {
    let placeSum = 0, best = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { s, events } = race(seed, straight), you = s.riders[0];
      expect(you.crashes, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      expect(events).toContain('crash');
      placeSum += s.place;
      const good = race(seed, rider).s;
      best += good.place;
      expect(you.finished === null || you.finished > good.riders[0].finished!).toBe(true);
    }
    expect(placeSum).toBeGreaterThan(best);
    expect(placeSum / 8).toBeGreaterThanOrEqual(3);
  });

  it('counts laps at the line, calls the last one, and finishes after the last', () => {
    const { s, events } = race(2, rider);
    expect(events.filter(e => e === 'lap')).toHaveLength(BIKE.laps - 2);
    expect(events.filter(e => e === 'final-lap')).toHaveLength(1);
    expect(events.filter(e => e === 'finish')).toHaveLength(1);
    expect(events.filter(e => e === 'go')).toHaveLength(1);
    const you = s.riders[0];
    expect(you.s).toBeGreaterThanOrEqual(RACE_LENGTH);
    expect(lapOf(you)).toBe(BIKE.laps + 1);
  });

  it('flies a rider off a ramp over the rocks behind it', () => {
    const ramp = DESERT_COURSE.find(t => t.kind === 'ramp')!;
    const s = createBikeRace(1);
    s.phase = 'race'; const you = s.riders[0];
    you.s = ramp.s - 30; you.l = ramp.l; you.speed = BIKE.top;
    const events: BikeEvent[] = [];
    for (let t = 0; t < 2; t += DT) { stepBikeRace(s, { steer: 0, brake: false }, DT); events.push(...s.events); }
    expect(events).toContain('ramp'); expect(events).toContain('land');
    expect(you.crashes).toBe(0);
  });

  it('grades by place and time', () => {
    const s = createBikeRace(1);
    s.phase = 'over'; s.riders[0].finished = BIKE.par - 2; s.place = 1;
    expect(bikeResult(s)!.grade).toBe('S');
    s.riders[0].finished = BIKE.par + 2; expect(bikeResult(s)!.grade).toBe('A');
    s.place = 2; expect(bikeResult(s)!.grade).toBe('B');
    s.place = 4; expect(bikeResult(s)!.grade).toBe('C');
    s.riders[0].finished = null; expect(bikeResult(s)!.line).toContain('未完賽');
  });
});
