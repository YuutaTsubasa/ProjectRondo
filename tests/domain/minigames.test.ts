import { describe, expect, it } from 'vitest';
import { EMPTY_MINIGAME_LOG, MINIGAME_SPOTS, NO_INPUT, logMinigame, minigameAt, parseMinigameLog, spotPoint, type MinigameInput, type MinigameRules } from '../../src/domain/minigames/minigame';
import { TENNIS, fairyTennis, type TennisState } from '../../src/domain/minigames/fairyTennis';
import { WANTS, hotSpringInn, type InnState } from '../../src/domain/minigames/hotSpringInn';
import { SNOW, snowballFight, type SnowState } from '../../src/domain/minigames/snowballFight';
import { BIKE, desertBike, layCourse, type BikeState } from '../../src/domain/minigames/desertBike';
import { TOWNS, nearestRoad } from '../../src/domain/continent/continent';
import { townLots, townWalkGrid } from '../../src/domain/continent/towns';
import { rng } from '../../src/domain/minigames/minigame';

/** Plays a game at 60 steps a second with `bot` choosing the controls, until it ends or `limit` seconds pass. */
function play<S>(rules: MinigameRules<S>, seed: number, bot: (s: S) => Partial<MinigameInput>, limit = 300) {
  let s = rules.create(seed);
  for (let t = 0; t < limit && !rules.result(s); t += 1 / 60) s = rules.step(s, { ...NO_INPUT, ...bot(s) }, 1 / 60);
  return { state: s, result: rules.result(s) };
}

describe('the towns’ games', () => {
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

  it('plays fairy tennis to five: a fairy beats a knight who never swings, and loses to one who always does', () => {
    const idle = play(fairyTennis, 3, () => ({}));
    expect(idle.result?.grade).toBe('C');
    expect((idle.state as TennisState).score).toEqual([0, TENNIS.target]);
    // A bot that stands under the ball and swings when it is close.
    const good = play(fairyTennis, 3, (s: TennisState) => ({
      left: s.ball.x < s.you.x - 6, right: s.ball.x > s.you.x + 6,
      actionPressed: (s.phase === 'serve' && s.server === 0) || (s.ball.vy > 0 && Math.hypot(s.ball.x - s.you.x, s.ball.y - s.you.y + 12) < TENNIS.reach - 4 && s.you.swing === 0),
    }));
    expect(good.result).not.toBeNull();
    expect((good.state as TennisState).longest).toBeGreaterThan(2);
    expect((good.state as TennisState).score[0]).toBeGreaterThan(0);
  });

  it('runs the inn for ninety seconds: seating guests and keeping the water right earns far more than idling', () => {
    const idle = play(hotSpringInn, 5, () => ({}));
    expect(idle.result?.score).toBe(0);
    expect((idle.state as InnState).lost).toBeGreaterThan(5);
    let frame = 0;
    const good = play(hotSpringInn, 5, (s: InnState) => {
      frame++;
      // Visit each bath in turn: seat whoever waits, and stoke it when it is cooler than its guest likes.
      const target = frame % 90 < 30 ? 0 : frame % 90 < 60 ? 1 : 2, b = s.baths[s.selected];
      const move = s.selected < target ? { right: frame % 2 === 0 } : s.selected > target ? { left: frame % 2 === 0 } : {};
      const want = b.guest ? WANTS[b.guest.want] : WANTS[1];
      return { ...move, actionPressed: !b.guest && frame % 10 === 0, altPressed: b.temp < (want.low + want.high) / 2 - 2 };
    });
    expect(good.result!.score).toBeGreaterThan(150);
    expect((good.state as InnState).happy).toBeGreaterThan(5);
  });

  it('ends a snowball fight after a minute or three hits, and rewards ducking and aim', () => {
    const idle = play(snowballFight, 7, () => ({}));
    expect((idle.state as SnowState).lives).toBe(0);
    expect(idle.result!.score).toBe(0);
    const good = play(snowballFight, 7, (s: SnowState) => {
      const danger = s.incoming.length > 0, target = s.kids.find(k => k.hit === null && k.up > .2);
      const x = target ? SNOW.walls[target.wall] : s.aim.x;
      return { down: danger, left: s.aim.x > x + 8, right: s.aim.x < x - 8, actionPressed: !danger && !!target && Math.abs(s.aim.x - x) < 20 };
    });
    expect((good.state as SnowState).time).toBe(0);
    expect((good.state as SnowState).lives).toBeGreaterThan(0);
    expect((good.state as SnowState).hits).toBeGreaterThan(15);
    expect(good.result!.grade).not.toBe('C');
  });

  it('lays a bike course that never closes all three lanes, and races it to the gate', () => {
    for (let seed = 1; seed < 20; seed++) {
      const course = layCourse(rng(seed)).filter(t => t.kind === 'cactus' || t.kind === 'rock');
      for (const t of course) expect(new Set(course.filter(u => Math.abs(u.at - t.at) < 8).map(u => u.lane)).size).toBeLessThan(3);
    }
    const idle = play(desertBike, 9, () => ({}));
    expect((idle.state as BikeState).finished).not.toBeNull();
    // A bot that changes lane away from whatever is ahead.
    const good = play(desertBike, 9, (s: BikeState) => {
      const ahead = (lane: number) => s.things.some(t => !t.used && t.lane === lane && (t.kind === 'cactus' || t.kind === 'rock') && t.at > s.you.at && t.at < s.you.at + 18);
      if (!ahead(s.you.lane) || s.held) return {};
      const free = [s.you.lane - 1, s.you.lane + 1].find(l => l >= 0 && l < BIKE.lanes && !ahead(l));
      return free === undefined ? {} : free < s.you.lane ? { left: true } : { right: true };
    });
    const bike = good.state as BikeState;
    expect(bike.crashes).toBeLessThan((idle.state as BikeState).crashes);
    expect(bike.finished!).toBeLessThan((idle.state as BikeState).finished!);
    expect(bike.place).toBe(1);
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
