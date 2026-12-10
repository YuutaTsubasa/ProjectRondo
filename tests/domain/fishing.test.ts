import { describe, expect, it } from 'vitest';
import { CAST, EMPTY_FISHING_LOG, FISH, FISHING_STEP, chargeAt, createFishing, fishWithin, logCatch, parseFishingLog, pickFish, stepFishing, type FishingEvent, type FishingInput, type FishingState } from '../../src/domain/fishing/fishing';
import { FISHING_SPOT, JETTY, JETTY_DECK_Y, nearFishingSpot, onJetty } from '../../src/domain/fishing/jetty';
import { isRegionPositionSafe, regionHeight } from '../../src/domain/region/regionLayout';
import { meadowHeight } from '../../src/domain/region/meadow';
import { SEA_Y } from '../../src/domain/city/cityPlan';

const idle: FishingInput = { held: false, pressed: false };
/** Steps until `done` holds or the time runs out, collecting events. */
function run(state: FishingState, input: (s: FishingState) => FishingInput, done: (s: FishingState) => boolean, seconds = 30): FishingEvent[] {
  const events: FishingEvent[] = [];
  for (let t = 0; t < seconds && !done(state); t += FISHING_STEP) { stepFishing(state, input(state)); events.push(...state.events); }
  return events;
}
/** Holds until the gauge reaches `power`, then lets go. */
function cast(state: FishingState, power: number): void {
  stepFishing(state, { held: true, pressed: true });
  run(state, s => ({ held: s.phase === 'charging' && s.power < power, pressed: false }), s => s.phase === 'waiting');
}

describe('fishing', () => {
  it('casts further the longer the gauge has charged', () => {
    const short = createFishing(1), long = createFishing(1);
    cast(short, .1); cast(long, .9);
    expect(short.cast).toBeGreaterThanOrEqual(CAST.min);
    expect(long.cast).toBeGreaterThan(short.cast + 15);
    expect(long.cast).toBeLessThanOrEqual(CAST.max);
  });

  it('swings the gauge up and back down while held', () => {
    expect(chargeAt(0)).toBe(0);
    expect(chargeAt(.8)).toBeCloseTo(1);
    expect(chargeAt(1.6)).toBeCloseTo(0);
  });

  it('bites after the float lands, and loses the fish if you do not strike', () => {
    const s = createFishing(7); cast(s, .5);
    const events = run(s, () => idle, x => x.phase === 'escaped');
    expect(events.map(e => e.type)).toContain('bite');
    expect(s.phase).toBe('escaped');
    expect(s.fish).toBeNull();
  });

  it('scares the fish off for a while when you strike too early', () => {
    const s = createFishing(3); cast(s, .5);
    const before = s.biteAt;
    stepFishing(s, { held: false, pressed: true });
    expect(s.events.map(e => e.type)).toEqual(['early']);
    expect(s.biteAt).toBeGreaterThan(s.time + 2);
    expect(s.biteAt).not.toBe(before);
  });

  it('lands a fish when reeled in with the line kept below snapping', () => {
    const s = createFishing(11); cast(s, .3);
    run(s, () => idle, x => x.phase === 'bite');
    stepFishing(s, { held: false, pressed: true });
    expect(s.phase).toBe('reeling');
    const events = run(s, x => ({ held: x.tension < .6 && x.run === 0, pressed: false }), x => x.phase !== 'reeling', 120);
    expect(s.phase).toBe('caught');
    const caught = events.find(e => e.type === 'caught');
    expect(caught && caught.type === 'caught' && caught.fish.size).toBeGreaterThan(0);
  });

  it('snaps the line when you reel without letting up', () => {
    // Far out, where the strong fish are, and never letting go.
    let snapped = 0;
    for (let seed = 0; seed < 20; seed++) {
      const s = createFishing(seed); cast(s, 1);
      run(s, () => idle, x => x.phase === 'bite');
      stepFishing(s, { held: false, pressed: true });
      run(s, () => ({ held: true, pressed: false }), x => x.phase !== 'reeling', 120);
      if (s.phase === 'snapped') snapped++;
    }
    expect(snapped).toBeGreaterThan(10);
  });

  it('only finds the rarer fish far out', () => {
    expect(fishWithin(CAST.min).every(f => f.stars === 1)).toBe(true);
    expect(fishWithin(CAST.max).map(f => f.id)).toContain('marlin');
    const s = createFishing(5);
    for (let i = 0; i < 200; i++) expect(pickFish(s, 6).species.reach).toBeLessThanOrEqual(6);
    for (let i = 0; i < 200; i++) { const f = pickFish(s, 25); expect(f.size).toBeGreaterThanOrEqual(f.species.size[0]); expect(f.size).toBeLessThanOrEqual(f.species.size[1]); }
  });

  it('is the same every time from the same seed', () => {
    const a = createFishing(42), b = createFishing(42);
    cast(a, .7); cast(b, .7);
    run(a, () => idle, x => x.phase !== 'waiting'); run(b, () => idle, x => x.phase !== 'waiting');
    expect(a).toEqual(b);
  });
});

describe('fishing log', () => {
  it('counts each kind and keeps the biggest', () => {
    const sardine = FISH[0];
    const one = logCatch(EMPTY_FISHING_LOG, { species: sardine, size: 15 });
    expect(one.first).toBe(true);
    const two = logCatch(one.log, { species: sardine, size: 20 });
    expect(two).toMatchObject({ first: false, record: true, log: { records: { sardine: { count: 2, best: 20 } } } });
    expect(logCatch(two.log, { species: sardine, size: 12 }).record).toBe(false);
  });

  it('reads back only well-formed entries for fish that exist', () => {
    expect(parseFishingLog(null)).toEqual(EMPTY_FISHING_LOG);
    expect(parseFishingLog({ version: 2, records: {} })).toEqual(EMPTY_FISHING_LOG);
    expect(parseFishingLog({ version: 1, records: { sardine: { count: 3, best: 18 }, kraken: { count: 1, best: 900 }, scad: { count: -1, best: 20 }, bream: { count: 1.5, best: 30 } } }))
      .toEqual({ version: 1, records: { sardine: { count: 3, best: 18 } } });
  });
});

describe('the cove jetty', () => {
  it('reaches from the shore out over the sea', () => {
    expect(meadowHeight(JETTY.fromX, JETTY.z)).toBeGreaterThan(SEA_Y);
    expect(meadowHeight(JETTY.toX, JETTY.z)).toBeLessThan(SEA_Y);
    expect(JETTY_DECK_Y).toBeGreaterThan(SEA_Y + 1.5);
  });

  it('is somewhere you can stand: level, and safe', () => {
    expect(onJetty(FISHING_SPOT.x, FISHING_SPOT.z)).toBe(true);
    expect(regionHeight(FISHING_SPOT.x, FISHING_SPOT.z, JETTY_DECK_Y + 1.2)).toBe(JETTY_DECK_Y);
    expect(isRegionPositionSafe({ x: FISHING_SPOT.x, y: JETTY_DECK_Y + 1.2, z: FISHING_SPOT.z })).toBe(true);
    expect(nearFishingSpot(FISHING_SPOT.x + 1, FISHING_SPOT.z)).toBe(true);
    expect(nearFishingSpot(JETTY.fromX, JETTY.z)).toBe(false);
    // Swimming under it, the sea floor is still the ground.
    expect(regionHeight(FISHING_SPOT.x, FISHING_SPOT.z, SEA_Y)).toBe(meadowHeight(FISHING_SPOT.x, FISHING_SPOT.z));
  });
});
