import { describe, expect, it } from 'vitest';
import { CITY_LOTS, insideOutline } from '../../src/domain/city/cityPlan';
import { CONTINENT_BOUNDS } from '../../src/domain/continent/continent';
import { isRegionPositionSafe, regionHeight } from '../../src/domain/region/regionLayout';
import { nearbyRegionPlace } from '../../src/domain/region/regionObjectives';
import { PARLOR_ARRIVAL, PARLOR_ENTRANCE } from '../../src/domain/town/mahjongParlor';
import { CELLAR_ARRIVAL, CELLAR_END_Z, GALLERY_ENTRANCE, GALLERY_RETURN, HALL, LOBBY_ARRIVAL, LOBBY_FROM_BELOW, LOOP, PASSAGE, PASSAGE_MIDDLE, atStairs, crossing, fromCellar, indoorsAt, inHall, nearbyLobbySpot, toCellar, toLobby } from '../../src/domain/town/gallery';

/** Open floor of the gallery: the hall, and the two bent passages. */
const open = (x: number, z: number): boolean => {
  if (z < 0) return open(-x, -z);
  if (z <= HALL.halfLength) return Math.abs(x) <= HALL.halfWidth;
  if (z <= HALL.halfLength + PASSAGE.leg) return Math.abs(x) <= PASSAGE.half;
  if (z <= HALL.halfLength + PASSAGE.leg + 2 * PASSAGE.half) return x >= -PASSAGE.half && x <= PASSAGE.across + PASSAGE.half;
  return z <= CELLAR_END_Z && Math.abs(x - PASSAGE.across) <= PASSAGE.half;
};

describe('白石藏品館 on the street', () => {
  it('has its door just outside a house, and lets the player out within reach of it on safe ground', () => {
    const block = (x: number, z: number) => CITY_LOTS.some(lot => insideOutline(x, z, lot.outline));
    expect(block(GALLERY_ENTRANCE.x, GALLERY_ENTRANCE.z)).toBe(false); expect(block(GALLERY_ENTRANCE.x + 2, GALLERY_ENTRANCE.z)).toBe(true);
    expect(isRegionPositionSafe(GALLERY_RETURN)).toBe(true);
    expect(GALLERY_RETURN.y - regionHeight(GALLERY_RETURN.x, GALLERY_RETURN.z)).toBeCloseTo(1.3);
    expect(nearbyRegionPlace(GALLERY_RETURN, [GALLERY_ENTRANCE], regionHeight)?.id).toBe('gallery');
    expect(nearbyRegionPlace(GALLERY_RETURN, [PARLOR_ENTRANCE], regionHeight)).toBeUndefined();
  });
});
describe('its rooms', () => {
  it('stand apart from each other and from the land', () => {
    expect(indoorsAt(PARLOR_ARRIVAL)).toBe('parlor'); expect(indoorsAt(LOBBY_ARRIVAL)).toBe('lobby'); expect(indoorsAt(LOBBY_FROM_BELOW)).toBe('lobby'); expect(indoorsAt(CELLAR_ARRIVAL)).toBe('cellar');
    expect(indoorsAt(GALLERY_RETURN)).toBeUndefined(); expect(indoorsAt({ x: 1700, y: 1.2, z: -80 })).toBeUndefined();
    expect(LOBBY_ARRIVAL.x).toBeGreaterThan(CONTINENT_BOUNDS.maxX + 300);
  });
  it('offers the desk from in front of it and the door by the door', () => {
    expect(nearbyLobbySpot(toLobby(LOBBY_ARRIVAL))).toBeUndefined(); expect(nearbyLobbySpot({ x: 0, y: 1.2, z: -6 })).toBe('exit'); expect(nearbyLobbySpot(toLobby(LOBBY_FROM_BELOW))).toBe('keeper');
    expect(nearbyLobbySpot({ x: 4, y: 1.2, z: 0 })).toBeUndefined(); expect(nearbyLobbySpot({ x: NaN, y: 1.2, z: 2 })).toBeUndefined();
    expect(atStairs(toCellar(CELLAR_ARRIVAL))).toBe(false); expect(atStairs({ x: -PASSAGE.across, y: 1.2, z: -CELLAR_END_Z + 1.5 })).toBe(true); expect(atStairs({ x: 0, y: 1.2, z: -12 })).toBe(false);
  });
});
describe('the walk without end', () => {
  it('moves a player from the middle of one passage to the same spot of the other', () => {
    const on = crossing({ x: PASSAGE_MIDDLE.x + .1, y: 1.2, z: PASSAGE_MIDDLE.z + .5 })!;
    expect(on).toMatchObject({ way: 'on', turned: false }); expect(on.to.x).toBeCloseTo(-PASSAGE_MIDDLE.x + .1); expect(on.to.z).toBeCloseTo(-PASSAGE_MIDDLE.z + .5);
    const back = crossing({ x: -PASSAGE_MIDDLE.x - .1, y: 1.2, z: -PASSAGE_MIDDLE.z + .5 })!;
    expect(back).toMatchObject({ way: 'back', turned: true }); expect(back.to.x).toBeCloseTo(-PASSAGE_MIDDLE.x + .1); expect(back.to.z).toBeCloseTo(-PASSAGE_MIDDLE.z - .5);
  });
  it('never moves them out of the hall, or on arrival', () => {
    for (let z = -HALL.halfLength; z <= HALL.halfLength; z++) for (const x of [-4, 0, 4]) expect(crossing({ x, y: 1.2, z })).toBeNull();
    for (const way of [crossing({ x: 6.1, y: 1, z: 15 })!, crossing({ x: -6.1, y: 1, z: -15 })!]) { expect(crossing(way.to)).toBeNull(); expect(inHall(way.to)).toBe(false); }
  });
  it('looks the same within sight of where the move happens', () => {
    // Everything seen from the middle of a passage lies within its cross part and the near end of its legs.
    for (let x = -PASSAGE.half - 1; x <= PASSAGE.across + PASSAGE.half + 1; x += .3) for (let z = HALL.halfLength + .05; z <= CELLAR_END_Z - .05; z += .3) {
      expect(open(x, z)).toBe(open(x - LOOP.x, z - LOOP.z));
      expect(open(x - LOOP.x, z - LOOP.z)).toBe(open(-LOOP.x - (x - LOOP.x), -LOOP.z - (z - LOOP.z)));
    }
    // And from there neither the hall nor the far end can be seen past the corners.
    const sees = (tx: number, tz: number, from: number) => { for (let t = 0; t <= 1; t += .005) if (!open(from + (tx - from) * t, PASSAGE_MIDDLE.z + 1.7 + (tz - PASSAGE_MIDDLE.z - 1.7) * t)) return false; return true; };
    for (let x = -4; x <= 4; x += .25) expect(sees(x, HALL.halfLength - .1, PASSAGE_MIDDLE.x)).toBe(false);
  });
  it('starts at the foot of the stairs', () => { const p = toCellar(CELLAR_ARRIVAL); expect(open(p.x, p.z)).toBe(true); expect(fromCellar(p)).toEqual(CELLAR_ARRIVAL); });
});
