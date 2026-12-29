import { describe, expect, it } from 'vitest';
import { LINE_LENGTH, STATIONS, STATION_AT, TRACK_OFFSET, linePoint, wrap } from '../../src/domain/railway/islandLine';
import { PILLARS, pillarBlocked, pillarFeet } from '../../src/domain/railway/pillars';
import { BENCH, CAR, CARS_PER_TRAIN, CAR_SPACING, DOORS, SEATS, besideSeat, cameraReach, carPose, fromCar, moveInCar, seatNear, stepsIn, toCar } from '../../src/domain/railway/railCar';
import { GATES, PLATFORM, STAIR_FOOT, fromStation, stationFoot, stationHere, toStation } from '../../src/domain/railway/stationPlan';
import { DWELL, HEADWAY, LAP_SECONDS, LOOPS, TOP_SPEED, TRAINS_PER_LOOP, nextTrain, trainAt } from '../../src/domain/railway/timetable';
import { regionHeight } from '../../src/domain/region/regionLayout';

const along = (step: number) => Array.from({ length: Math.ceil(LINE_LENGTH / step) }, (_, i) => i * step);

describe('the island line', () => {
  it('passes every station and comes back to where it began', () => {
    STATIONS.forEach((s, i) => { const p = linePoint(STATION_AT[i]); expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeLessThan(.2); expect(p.floor).toBeCloseTo(s.floor, 1); });
    const a = linePoint(LINE_LENGTH - .1), b = linePoint(.1); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(.3);
  });
  it('clears the land under both tracks, and never climbs or turns too hard', () => {
    for (const s of along(6)) {
      const p = linePoint(s), after = linePoint(s + 4), turn = Math.abs(Math.atan2(Math.sin(after.yaw - p.yaw), Math.cos(after.yaw - p.yaw)));
      for (const side of [-TRACK_OFFSET - 2.1, 0, TRACK_OFFSET + 2.1]) expect(p.floor - regionHeight(p.x + side * Math.cos(p.yaw), p.z - side * Math.sin(p.yaw)), `at ${s}`).toBeGreaterThan(5.5);
      expect(Math.abs(p.grade)).toBeLessThan(.14); expect(4 / Math.max(turn, 1e-6), `bend at ${s}`).toBeGreaterThan(45);
    }
  });
  it('stands on pillars close together and out of the way', () => {
    PILLARS.forEach((pillar, i) => {
      const s = pillar.at, gap = wrap(PILLARS[(i + 1) % PILLARS.length].at - s);
      for (const foot of pillarFeet(pillar)) expect(pillarBlocked(foot.x, foot.z), `pillar at ${s}`).toBe(false);
      if (!STATION_AT.some(at => wrap(at - s) < gap)) expect(gap).toBeLessThan(65);
    });
  });
});

describe('the stations', () => {
  it('bring their stairs down to the ground', () => {
    for (const s of STATIONS) { const foot = stationFoot(s); expect(Math.abs(regionHeight(foot.x, foot.z) - STAIR_FOOT[s.id]), s.id).toBeLessThan(.25); }
  });
  it('know who stands on them, and not who walks beneath', () => {
    STATIONS.forEach((s, i) => { expect(stationHere({ x: s.x, y: s.floor, z: s.z })).toBe(i); expect(stationHere({ x: s.x, y: s.floor - 5, z: s.z })).toBeNull(); });
  });
  it('have a gate at every door of a train of either loop', () => {
    for (const loop of LOOPS) for (let t = 0; t < LAP_SECONDS; t += 5) {
      const train = trainAt(loop, 0, t); if (train.stopped === null) continue;
      for (let car = 0; car < CARS_PER_TRAIN; car++) for (const z of DOORS) {
        const p = toStation(STATIONS[train.stopped], fromCar(carPose(train, car), { x: -CAR.halfWidth, y: 0, z }));
        expect(Math.min(...GATES.map(g => Math.abs(g - p.z)))).toBeLessThan(.25);
        expect(Math.sign(p.x)).toBe(loop === 'inner' ? 1 : -1); expect(Math.abs(p.x) - PLATFORM.halfWidth).toBeLessThan(.4);
      }
    }
  });
});

describe('the timetable', () => {
  it('moves smoothly, opens its doors only when standing, and runs the two loops opposite ways', () => {
    for (const loop of LOOPS) for (let t = 0; t < LAP_SECONDS; t += .25) {
      const a = trainAt(loop, 1, t), b = trainAt(loop, 1, t + .25), moved = loop === 'inner' ? wrap(b.at - a.at) : wrap(a.at - b.at);
      expect(Math.min(moved, LINE_LENGTH - moved)).toBeLessThan(TOP_SPEED * .25 + .01); if (moved > .01) expect(moved).toBeLessThan(TOP_SPEED);
      if (a.doors > 0) { expect(a.speed).toBe(0); expect(a.stopped).not.toBeNull(); }
    }
  });
  it('never lets two trains of a loop meet', () => {
    for (let t = 0; t < HEADWAY; t += .5) {
      const at = Array.from({ length: TRAINS_PER_LOOP }, (_, i) => trainAt('inner', i, t).at).sort((a, b) => a - b);
      at.forEach((s, i) => expect(wrap(at[(i + 1) % at.length] - s)).toBeGreaterThan(CAR_SPACING * CARS_PER_TRAIN + 20));
    }
  });
  it('tells the wait for the next train', () => {
    for (const loop of LOOPS) for (let station = 0; station < STATIONS.length; station++) for (const t of [0, 13, 40]) {
      const wait = nextTrain(loop, station, t); expect(wait).toBeLessThanOrEqual(HEADWAY - DWELL + 1);
      expect(Array.from({ length: TRAINS_PER_LOOP }, (_, i) => trainAt(loop, i, t + wait + .05).stopped)).toContain(station);
    }
  });
});

describe('a car', () => {
  const walk = (from: { x: number; y: number; z: number }, v: { x: number; z: number }, doors: number, seconds: number) => {
    let at = from, out = false; for (let t = 0; t < seconds && !out; t += 1 / 60) ({ at, out } = moveInCar(at, { x: v.x, y: 0, z: v.z }, doors, 1 / 60)); return { at, out };
  };
  it('keeps its own axes on the move', () => {
    const pose = carPose(trainAt('outer', 2, 60), 1), p = { x: 1.2, y: .4, z: -3 }, back = toCar(pose, fromCar(pose, p));
    expect(back.x).toBeCloseTo(p.x); expect(back.y).toBeCloseTo(p.y); expect(back.z).toBeCloseTo(p.z);
  });
  it('is entered and left by open doors alone', () => {
    const step = { x: -CAR.halfWidth + .2, y: 0, z: DOORS[1] };
    expect(stepsIn(step, 1)).toBe(true); expect(stepsIn(step, 0)).toBe(false); expect(stepsIn({ ...step, z: 0 }, 1)).toBe(false);
    expect(walk({ x: -1, y: 0, z: DOORS[0] }, { x: -4, z: 0 }, 1, 2).out).toBe(true);
    expect(walk({ x: -1, y: 0, z: DOORS[0] }, { x: -4, z: 0 }, 0, 2).out).toBe(false);
    // Whoever stands in the doorway as it shuts ends up inside.
    expect(walk({ x: -1.9, y: 0, z: DOORS[0] }, { x: 0, z: 0 }, 0, 1).at.x).toBeGreaterThan(-CAR.halfWidth + CAR.wall);
  });
  it('holds whoever walks about in it, round the bench', () => {
    for (let a = 0; a < 6.28; a += .1) { const { at } = walk({ x: 1.3, y: 0, z: 1 }, { x: Math.sin(a) * 5, z: Math.cos(a) * 5 }, 0, 4); expect(Math.abs(at.x)).toBeLessThan(CAR.halfWidth); expect(Math.abs(at.z)).toBeLessThan(CAR.halfLength); expect(Math.abs(at.x) < BENCH.halfWidth && Math.abs(at.z) < BENCH.halfLength).toBe(false); }
  });
  it('offers the seat at hand, and stands people up beside it', () => {
    for (const seat of SEATS) expect(seatNear(besideSeat(seat))).toBe(seat);
    expect(seatNear({ x: 1, y: 0, z: 6 })).toBeUndefined();
  });
  it('keeps the camera inside', () => {
    expect(cameraReach({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.6, z: 3 })).toBe(1);
    // Through the door it trails behind, without a jump on the way in.
    let last = 1; for (let x = -2.2; x < 1; x += .02) { const reach = cameraReach({ x, y: 1.5, z: DOORS[0] }, { x: x - 5, y: 1.6, z: DOORS[0] }); expect(Math.abs(reach - last)).toBeLessThan(.06); last = reach; }
    const reach = cameraReach({ x: 1, y: 1.5, z: 0 }, { x: 6, y: 1.5, z: 0 }); expect(1 + 5 * reach).toBeLessThan(CAR.halfWidth);
  });
});

it('turns stations about their middle', () => { for (const s of STATIONS) { const p = fromStation(s, 2, 5), back = toStation(s, p); expect(back.x).toBeCloseTo(2); expect(back.z).toBeCloseTo(5); } });
