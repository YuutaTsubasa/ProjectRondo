import { describe, expect, it } from 'vitest';
import { CITY_DECKS, SEA_Y, deckHeight, isLand } from '../../../src/domain/city/cityPlan';
import { isRegionPositionSafe, regionHeight } from '../../../src/domain/region/regionLayout';
import { GUIDE_SPOT, LANDING, LESSONS, VOYAGE_LINES_AT, VOYAGE_SECONDS, lessonsOver, nearGuide, startLessons, stepLessons, voyageAt, voyageLine, type LessonSample, type LessonState } from '../../../src/domain/story/opening';
import { LESSON_COPY, VOYAGE_LINES, openingChapter, openingTalk } from '../../../src/content/openingStory';
import { inputHint } from '../../../src/presentation/input/hints';
import { cityObstacles } from '../../../src/presentation/city/cityDressing';

const still: LessonSample = { planarSpeed: 0, verticalSpeed: 0, airborne: false, airJumped: false, swordSeconds: null, dashing: false };
const run = (state: LessonState, ...frames: Partial<LessonSample>[]) => frames.reduce<LessonState>((s, f) => stepLessons(s, { ...still, ...f }, .1), state);

describe('the voyage', () => {
  it('sails over open water, clear of the breakwaters and piers, and slows in to the pier', () => {
    for (let t = 0; t <= VOYAGE_SECONDS; t += .1) {
      const { x, z, yaw } = voyageAt(t);
      for (const along of [-7.5, 0, 7.5]) for (const beam of [-2.5, 2.5]) {
        const px = x + Math.sin(yaw) * along - Math.cos(yaw) * beam, pz = z + Math.cos(yaw) * along + Math.sin(yaw) * beam;
        expect(isLand(px, pz), `at ${t}`).toBe(false);
        expect(CITY_DECKS.some(d => deckHeight(d, px, pz) !== null), `pier at ${t}`).toBe(false);
      }
    }
    const a = voyageAt(VOYAGE_SECONDS - .1), b = voyageAt(VOYAGE_SECONDS);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(.1);
    expect(Math.hypot(b.x - LANDING.x, b.z - LANDING.z)).toBeLessThan(16);
  });
  it('has a line for each of its times', () => {
    expect(VOYAGE_LINES).toHaveLength(VOYAGE_LINES_AT.length);
    expect([0, ...VOYAGE_LINES_AT].map(voyageLine)).toEqual([-1, 0, 1, 2]);
  });
});

it('lands on the pier, with the guide on clear ground in reach of the quay', () => {
  expect(isRegionPositionSafe(LANDING)).toBe(true);
  expect(LANDING.y - regionHeight(LANDING.x, LANDING.z, LANDING.y)).toBeCloseTo(1.3, 1);
  expect(LANDING.y).toBeGreaterThan(SEA_Y);
  expect(regionHeight(GUIDE_SPOT.x, GUIDE_SPOT.z)).toBe(GUIDE_SPOT.y);
  expect(nearGuide({ ...GUIDE_SPOT, y: GUIDE_SPOT.y + 1.2 })).toBe(true);
  expect(nearGuide(LANDING)).toBe(false);
  for (const [x, z, radius] of cityObstacles()) expect(Math.hypot(x - GUIDE_SPOT.x, z - GUIDE_SPOT.z), `${x}, ${z}`).toBeGreaterThan(radius + .5);
});

describe('the lessons', () => {
  it('counts each move when it starts, and only while it is taught', () => {
    const up = { airborne: true, verticalSpeed: 6 };
    let s = run(startLessons(), {}, { swordSeconds: .1 }, up, up, {});
    expect(s).toMatchObject({ index: 0, done: 1 });
    // Stepping off the pier is not a jump.
    s = run(s, { airborne: true, verticalSpeed: -1 }, {});
    expect(s.done).toBe(1);
    s = run(s, up);
    expect(s.index).toBe(1);
    s = run(s, { ...up, airJumped: true }, { ...up, airJumped: true }, {});
    expect(s).toMatchObject({ index: 2, done: 0 });
    // The second swing cuts the first short.
    s = run(s, { swordSeconds: .1 }, { swordSeconds: .3 }, { swordSeconds: .05 });
    expect(s.index).toBe(3);
    for (let i = 0; i < 20; i++) s = run(s, { planarSpeed: 10 });
    expect(s.done).toBe(0);
    for (let i = 0; i < 41; i++) s = run(s, { planarSpeed: 10, dashing: true });
    expect(lessonsOver(s)).toBe(true);
    expect(run(s, up)).toBe(s);
  });
  it('has words for every lesson', () => { for (const { id } of LESSONS) expect(LESSON_COPY[id].say).not.toBe(''); });
  it('names the button that really dashes on the overworld', () => {
    const names = (device: 'keyboard' | 'gamepad' | 'touch', family: 'xbox' | 'playstation' = 'xbox') => inputHint(LESSON_COPY.dash.key, { device, family });
    expect([names('keyboard'), names('gamepad'), names('gamepad', 'playstation'), names('touch')]).toEqual(['F', 'RT', 'R2', '衝刺']);
  });
});

it.each(['greeting', 'farewell'] as const)('%s reads with either knight’s name', id => {
  for (const [hero, name, other] of [['male', '羅都', '蘿多'], ['female', '蘿多', '羅都']] as const) {
    const lines = [...openingTalk(id, hero).nodes.values()].map(n => `${n.speaker}：${n.line}`).join('\n');
    expect(lines).toContain(name); expect(lines).not.toContain(other); expect(lines).not.toContain('{');
  }
  expect(openingChapter(id).entries.some(e => e.id === id)).toBe(true);
});
