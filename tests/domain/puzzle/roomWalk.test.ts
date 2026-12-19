import { describe, expect, it } from 'vitest';
import { DREAM_ROOMS, parseRoom, startState, type RoomState } from '../../../src/domain/puzzle/pushRoom';
import { ROOM_RUN, enterRoom, knightCell, roomToRoute, stepWalk, type Walker } from '../../../src/domain/puzzle/roomWalk';

// 水門: the knight comes in at (2,5); the block stands at (3,3), the plate at (3,2), the lever at (5,4).
const room = parseRoom(DREAM_ROOMS[0]);
const walk = (w: Walker, state: RoomState, stick: { x: number; y: number }, seconds: number, strike = false) => {
  let s = state, pushes = 0, resets = 0;
  for (let t = 0; t < seconds; t += 1 / 120) {
    const step = stepWalk(room, s, w, stick, strike && t === 0, 1 / 120);
    s = step.state; pushes += +step.pushed; resets += +step.reset;
  }
  return { state: s, pushes, resets };
};

describe('walking a push-block room', () => {
  it('comes in at the entrance looking north, in line with the road', () => {
    const w = enterRoom(room, 'entrance');
    expect([knightCell(w), w.view]).toEqual([[2, 5], 1]);
    expect(roomToRoute(room, w.x, w.z)).toEqual({ along: 1.25, across: 0 });
  });

  it('is stopped by walls, and pushes a block only after leaning on it a moment', () => {
    const w = enterRoom(room, 'entrance');
    let { state } = walk(w, startState(room), { x: 0, y: 1 }, 1.2);
    // Up two cells to (2,3), beside the block; a wall on the west stops the knight at (1,_) after that.
    state = walk(w, state, { x: 0, y: -1 }, 0).state;
    expect(knightCell(w)[1]).toBeLessThanOrEqual(3);
    w.x = 2.5; w.z = 3.5;
    const short = walk(w, state, { x: 1, y: 0 }, .25);
    expect(short.pushes).toBe(0);
    const long = walk(w, short.state, { x: 1, y: 0 }, .3);
    expect(long.pushes).toBe(1);
    expect(long.state.blocks[0]).toEqual([4, 3]);
    const wall = walk(w, long.state, { x: -1, y: 0 }, 2);
    expect(w.x).toBeCloseTo(1.3, 2);
    expect(wall.pushes).toBe(0);
  });

  it('runs on past a block it only clips the corner of, and lines up behind one it stands nearly half behind', () => {
    const w = enterRoom(room, 'entrance');
    w.x = 1.5; w.z = 4.2;
    const past = walk(w, startState(room), { x: 1, y: 0 }, 1);
    expect(past.pushes).toBe(0);
    expect(w.x).toBeGreaterThan(4);
    w.x = 2.9; w.z = 4.5; w.hold = 0;
    expect(walk(w, startState(room), { x: 0, y: 1 }, .6).pushes).toBeGreaterThan(0);
  });

  it('boosts on the way it faces with the stick let go, faster than it runs', () => {
    const w = enterRoom(room, 'entrance');
    for (let t = 0; t < .15; t += 1 / 120) stepWalk(room, startState(room), w, { x: 0, y: 0, boost: true }, false, 1 / 120);
    expect(w.speed).toBeGreaterThan(ROOM_RUN);
    expect(w.z).toBeLessThan(5);
  });

  it('puts the room back when the sword strikes the lever', () => {
    const w = enterRoom(room, 'entrance');
    w.x = 4.5; w.z = 4.5;
    const moved: RoomState = { ...startState(room), blocks: [[4, 2]] };
    expect(walk(w, moved, { x: 0, y: 0 }, .1).state.blocks[0]).toEqual([4, 2]);
    const struck = walk(w, moved, { x: 0, y: 0 }, .1, true);
    expect(struck.resets).toBe(1);
    expect(struck.state.blocks[0]).toEqual([3, 3]);
  });

  it('leaves by the exit only once its door is open', () => {
    const w = enterRoom(room, 'entrance'), held: RoomState = { ...startState(room), blocks: [[3, 2]] };
    w.x = 2.5; w.z = 1.5;
    let out = null;
    for (let t = 0; t < 2 && !out; t += 1 / 120) out = stepWalk(room, startState(room), w, { x: 0, y: 1 }, false, 1 / 120).out;
    expect(out).toBeNull();
    expect(w.z).toBeCloseTo(1.3, 2);
    for (let t = 0; t < 2 && !out; t += 1 / 120) out = stepWalk(room, held, w, { x: 0, y: 1 }, false, 1 / 120).out;
    expect(out).toBe('exit');
  });
});
