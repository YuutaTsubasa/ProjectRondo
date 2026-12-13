import { describe, expect, it } from 'vitest';
import { EMPTY_MINIGAME_LOG, MINIGAME_SPOTS, logMinigame, minigameAt, parseMinigameLog, spotPoint } from '../../../src/domain/minigames/minigame';
import { TOWNS, nearestRoad } from '../../../src/domain/continent/continent';
import { townLots, townWalkGrid } from '../../../src/domain/continent/towns';

describe('the towns’ games: spots and the score book', () => {
  it('has a spot in each town, on open ground the knight can reach', () => {
    for (const town of TOWNS) {
      const spots = MINIGAME_SPOTS.filter(s => s.town === town.id);
      expect(spots, town.name).toHaveLength(1);
      const p = spotPoint(spots[0]);
      expect(minigameAt(p.x, p.z)?.id).toBe(spots[0].id);
      expect(townWalkGrid(town).heightAt(p.x, p.z), town.name).not.toBeNull();
      for (const lot of townLots(town)) expect(Math.hypot(lot.x - p.x, lot.z - p.z)).toBeGreaterThan(8);
    }
  });

  it('keeps a book of best scores and plays', () => {
    const first = logMinigame(EMPTY_MINIGAME_LOG, 'desert-bike', 900), second = logMinigame(first.log, 'desert-bike', 1200), third = logMinigame(second.log, 'desert-bike', 300);
    expect([first.record, second.record, third.record]).toEqual([false, true, false]);
    expect(third.log).toEqual({ version: 1, best: { 'desert-bike': 1200 }, plays: { 'desert-bike': 3 } });
    expect(parseMinigameLog(JSON.parse(JSON.stringify(third.log)))).toEqual(third.log);
    expect(parseMinigameLog({ version: 1, best: { 'desert-bike': -1, nope: 3, 'fairy-tennis': 40 }, plays: 'x' })).toEqual({ version: 1, best: { 'fairy-tennis': 40 }, plays: {} });
  });

  it('keeps the game spots off the roads', () => {
    for (const spot of MINIGAME_SPOTS) { const p = spotPoint(spot); expect(nearestRoad(p.x, p.z).distance, spot.id).toBeGreaterThan(2); }
  });
});
