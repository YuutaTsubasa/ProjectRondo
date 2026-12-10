import { describe, expect, it } from 'vitest';
import { createWalkGrid } from '../../src/domain/city/cityWalks';
import type { Home } from '../../src/domain/city/townsfolk';
import { regionHeight } from '../../src/domain/region/regionLayout';
import { PARLOR_ENTRANCE } from '../../src/domain/town/mahjongParlor';
import { POST_OFFICE, nearPostCounter } from '../../src/domain/post/postOffice';
import {
  EMPTY_LETTER_LOG, FIRST_LETTERS, MAX_LETTERS, PAR_SPEED, STOP_SECONDS, deliverLetter, finishLetterRound, gradeFor, letterAddresses, letterAt, lettersForRound, lettersLeft,
  logLetterRound, nearestLetter, parSeconds, parseLetterLog, pathLength, pickAddresses, planLetterRound, postageFor, routeLength, seededRandom, shortestRoute, type Address, type LetterRound,
} from '../../src/domain/post/letterRound';

/** Front steps of real city houses, as `createCityDressing` reports them, plus two that no letter can reach. */
const HOMES: readonly Home[] = [
  { x: 1.31, z: 22.33 }, { x: 7.2, z: -26.29 }, { x: 6.4, z: -15.89 }, { x: 31.2, z: -21 }, { x: -34.2, z: -21.4 }, { x: -22.5, z: -7.8 },
  { x: -13.49, z: 2.41 }, { x: 3.31, z: 8.33 }, { x: 24.81, z: 27.2 }, { x: -38.17, z: 96.22 }, { x: -29.78, z: 77.56 }, { x: -16.28, z: 101.03 },
  { x: 4.5, z: 102.8 }, { x: 12.56, z: 128.38 }, { x: -0.56, z: 144.8 }, { x: -47.87, z: 199.2 }, { x: -7.71, z: 215.78 }, { x: 103.8, z: 103.52 },
  { x: 59.2, z: 127 }, { x: -134, z: 48 },
];
/** The fruit stall that stands in front of one shop, as `cityObstacles` has it. */
const grid = createWalkGrid([[5.6, -16, 1.7]]);
const town = { homes: HOMES, grid };
const AVOID = [POST_OFFICE, PARLOR_ENTRANCE];

describe('the post office', () => {
  it('serves at the shop door at the top of South Street, on the walk grid at street level', () => {
    expect(Math.abs(regionHeight(POST_OFFICE.x, POST_OFFICE.z) - POST_OFFICE.y)).toBeLessThan(.05);
    const step = grid.nearest(POST_OFFICE.x, POST_OFFICE.z, 1.6)!;
    // Joined to the rest of the city, not a pocket beside a stair: the gate, the harbour, the upper town.
    for (const [x, z] of [[0, -50], [-41, 80], [76, 110]]) expect(grid.path(step, grid.nearest(x, z, 5)!)).not.toBeNull();
    expect(nearPostCounter({ x: POST_OFFICE.x - 1.5, y: POST_OFFICE.y + 1.2, z: POST_OFFICE.z })).toBe(true);
    expect(nearPostCounter({ x: POST_OFFICE.x - 3, y: POST_OFFICE.y + 1.2, z: POST_OFFICE.z })).toBe(false);
    expect(nearPostCounter({ x: POST_OFFICE.x, y: POST_OFFICE.y + 6, z: POST_OFFICE.z })).toBe(false);
  });
});

describe('addresses', () => {
  it('names each door by its street and house number, and leaves out doors the walk grid does not reach', () => {
    const addresses = letterAddresses(town, AVOID);
    const homes = addresses.map(a => a.home);
    expect(homes).not.toContain(0); // the post office itself
    expect(homes).not.toContain(6); // the mahjong parlor
    expect(homes).not.toContain(2); // a stall stands in front of it
    expect(homes).not.toContain(19); // the lighthouse pad, off the grid
    expect(addresses.find(a => a.home === 1)?.name).toBe('南門街 2 號');
    expect(addresses.find(a => a.home === 14)?.name).toBe('成員街 15 號');
    for (const a of addresses) expect(Math.abs(a.y - grid.heightAt(a.cell[0], a.cell[1])!)).toBe(0);
  });

  it('picks the same spread-out houses from the same seed', () => {
    const candidates = letterAddresses(town, AVOID), origin = { x: POST_OFFICE.x, z: POST_OFFICE.z };
    const pick = (seed: number) => pickAddresses(candidates, 4, seededRandom(seed), origin, () => true).map(a => a.home);
    expect(pick(7)).toEqual(pick(7));
    expect(new Set([1, 2, 3, 4, 5, 6].map(seed => pick(seed).join())).size).toBeGreaterThan(1);
    for (const seed of [1, 2, 3, 4, 5]) {
      const chosen = pickAddresses(candidates, 4, seededRandom(seed), origin, () => true);
      expect(chosen).toHaveLength(4);
      for (const a of chosen) {
        expect(Math.hypot(a.x - origin.x, a.z - origin.z)).toBeGreaterThanOrEqual(14);
        for (const b of chosen) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(14);
      }
    }
  });

  it('never picks a house the post office cannot walk to, and asks only about houses it would pick', () => {
    const candidates = letterAddresses(town, AVOID), asked: number[] = [];
    const chosen = pickAddresses(candidates, 3, seededRandom(3), POST_OFFICE, a => { asked.push(a.home); return a.home % 2 === 0; });
    expect(chosen.map(a => a.home % 2)).toEqual([0, 0, 0]);
    expect(new Set(asked).size).toBe(asked.length);
  });

  it('closes up the spacing rather than come back short', () => {
    const near: Address[] = [0, 1, 2].map(i => ({ home: i, name: '', x: 20 + i * 3, y: 2, z: 0, cell: [20 + i * 3, 0] }));
    expect(pickAddresses(near, 3, seededRandom(1), { x: 0, z: 0 }, () => true)).toHaveLength(3);
  });
});

describe('routes', () => {
  /** Stops on a line: post office at 0, then addresses at 30, 10 and 20 metres. */
  const line = [0, 30, 10, 20];
  const legs = line.map(a => line.map(b => Math.abs(a - b)));

  it('measures a visiting order from the post office', () => {
    expect(routeLength(legs, [1, 2, 0])).toBe(30);
    expect(routeLength(legs, [0, 1, 2])).toBe(30 + 20 + 10);
  });

  it('finds the shortest open walk through every address', () => {
    expect(shortestRoute(legs)).toEqual({ order: [1, 2, 0], length: 30 });
    const random = seededRandom(11);
    const points = Array.from({ length: 6 }, () => [random() * 100, random() * 100] as const);
    const square = points.map(([ax, az]) => points.map(([bx, bz]) => Math.hypot(ax - bx, az - bz)));
    const best = shortestRoute(square);
    expect(new Set(best.order).size).toBe(5);
    for (let k = 0; k < 200; k++) {
      const order = [0, 1, 2, 3, 4].sort(() => random() - .5);
      expect(routeLength(square, order)).toBeGreaterThanOrEqual(best.length - 1e-9);
    }
  });

  it('adds up a path', () => {
    expect(pathLength([[0, 0], [3, 4], [3, 10]])).toBe(11);
  });
});

describe('grading and postage', () => {
  it('sets par from the best route at a running pace with a moment at each door', () => {
    expect(parSeconds(160, 4)).toBe(160 / PAR_SPEED + 4 * STOP_SECONDS);
  });

  it('grades the time against par', () => {
    expect(gradeFor(30, 30)).toBe('S');
    expect(gradeFor(33, 30)).toBe('S');
    expect(gradeFor(33.1, 30)).toBe('A');
    expect(gradeFor(39, 30)).toBe('A');
    expect(gradeFor(48, 30)).toBe('B');
    expect(gradeFor(48.1, 30)).toBe('C');
  });

  it('pays more for more letters, a longer route and a better grade', () => {
    expect(postageFor('B', 3, 200)).toBe(80);
    expect(postageFor('S', 3, 200)).toBeGreaterThan(postageFor('A', 3, 200));
    expect(postageFor('A', 3, 200)).toBeGreaterThan(postageFor('B', 3, 200));
    expect(postageFor('B', 3, 200)).toBeGreaterThan(postageFor('C', 3, 200));
    expect(postageFor('B', 5, 200)).toBeGreaterThan(postageFor('B', 3, 200));
  });

  it('adds a letter every two rounds, up to five', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(lettersForRound)).toEqual([FIRST_LETTERS, 3, 4, 4, MAX_LETTERS, 5, 5]);
  });
});

describe('a round in the city', () => {
  const plan = (seed: number, count = 3) => planLetterRound(town, POST_OFFICE, count, seededRandom(seed), AVOID)!;

  it('picks reachable houses and walks the city, not the crow’s line', () => {
    const round = plan(5, 4);
    expect(round.addresses).toHaveLength(4);
    expect(plan(5, 4)).toEqual(round);
    for (const [i, row] of round.legs.entries()) for (const [j, metres] of row.entries()) {
      expect(metres).toBe(round.legs[j][i]);
      if (i && j && i !== j) {
        const a = round.addresses[i - 1], b = round.addresses[j - 1];
        expect(metres).toBeGreaterThanOrEqual(Math.hypot(a.cell[0] - b.cell[0], a.cell[1] - b.cell[1]) - 1e-6);
      }
    }
    expect(round.best.length).toBe(routeLength(round.legs, round.best.order));
    expect(round.par).toBe(parSeconds(round.best.length, 4));
  });

  it('takes letters at the door, guides to the nearest one left, and grades the order walked', () => {
    let round: LetterRound = plan(2);
    const [first, second, third] = round.addresses;
    const at = (a: Address, lift = 1.2) => ({ x: a.x, y: a.y + lift, z: a.z });
    expect(letterAt(round, at(first, 8))).toBeUndefined();
    expect(letterAt(round, at(first))).toBe(0);
    expect(nearestLetter(round, first.x, first.z)).toBe(first);
    round = deliverLetter(round, 0);
    expect(deliverLetter(round, 0)).toBe(round);
    expect(letterAt(round, at(first))).toBeUndefined();
    expect(nearestLetter(round, first.x, first.z)).not.toBe(first);
    expect(lettersLeft(round)).toBe(2);
    round = deliverLetter(deliverLetter(round, 2), 1);
    expect(lettersLeft(round)).toBe(0);
    expect(nearestLetter(round, second.x, third.z)).toBeUndefined();
    const result = finishLetterRound(round, round.par);
    expect(result.grade).toBe('S');
    expect(result.yours).toEqual({ order: [0, 2, 1], length: routeLength(round.legs, [0, 2, 1]) });
    expect(result.yours.length).toBeGreaterThanOrEqual(result.best.length);
    expect(result.pay).toBe(postageFor('S', 3, round.best.length));
  });

  it('has no round when the walk grid does not reach the counter', () => {
    expect(planLetterRound(town, { x: -134, z: 48 }, 3, seededRandom(1))).toBeNull();
  });
});

describe('the post office book', () => {
  const result = (grade: 'S' | 'B', seconds: number) => ({ seconds, par: 40, grade, pay: 90, yours: { order: [], length: 0 }, best: { order: [], length: 0 } });

  it('counts rounds, postage and grades, and keeps the best time against par', () => {
    const first = logLetterRound(EMPTY_LETTER_LOG, result('B', 60));
    expect(first.record).toBe(true);
    const second = logLetterRound(first.log, result('S', 42));
    expect(second.record).toBe(true);
    const third = logLetterRound(second.log, result('B', 50));
    expect(third.record).toBe(false);
    expect(third.log).toEqual({ version: 1, rounds: 3, pay: 270, grades: { S: 1, A: 0, B: 2, C: 0 }, bestRatio: 42 / 40 });
  });

  it('reads back only what is well formed', () => {
    expect(parseLetterLog(null)).toEqual(EMPTY_LETTER_LOG);
    expect(parseLetterLog({ version: 2, rounds: 4 })).toEqual(EMPTY_LETTER_LOG);
    expect(parseLetterLog({ version: 1, rounds: 4, pay: 310, grades: { S: 1, A: 'x', B: -2, C: 3 }, bestRatio: 1.05 }))
      .toEqual({ version: 1, rounds: 4, pay: 310, grades: { S: 1, A: 0, B: 0, C: 3 }, bestRatio: 1.05 });
    expect(parseLetterLog({ version: 1, rounds: 1.5, pay: 'lots', bestRatio: -1 })).toEqual(EMPTY_LETTER_LOG);
  });
});
