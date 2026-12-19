import { describe, expect, it } from 'vitest';
import {
  DREAM_ROOMS, HEADINGS, blockAt, doorOpen, key, parseRoom, plateDown, push, startState, walkable,
  type Cell, type Heading, type Room, type RoomState,
} from '../../../src/domain/puzzle/pushRoom';

const rooms = DREAM_ROOMS.map(parseRoom);
const step = ([c, r]: Cell, h: Heading): Cell => [c + HEADINGS[h][0], r + HEADINGS[h][1]];

/**
 * The fewest moves (a step or a push) from the knight at `from` to walking out through the room's exit, or null if it
 * cannot be done. The knight only walks here: a jump over a pit takes it nowhere a block can follow.
 */
function solve(room: Room, state: RoomState = startState(room), from: Cell = room.start, limit = 200_000): number | null {
  const seen = new Set<string>(), queue: [Cell, RoomState, number][] = [[from, state, 0]];
  const id = (k: Cell, s: RoomState) => `${key(k)}|${s.blocks.map(b => b ? key(b) : '-').join(';')}`;
  seen.add(id(from, state));
  while (queue.length && seen.size < limit) {
    const [knight, s, moves] = queue.shift()!;
    for (const h of Object.keys(HEADINGS) as Heading[]) {
      const to = step(knight, h), block = blockAt(s, to);
      let next: RoomState = s;
      if (block >= 0) { const pushed = push(room, s, block, h, knight); if (!pushed) continue; next = pushed; }
      if (!walkable(room, next, to, knight)) continue;
      if (to[0] === room.exit[0] && to[1] === room.exit[1]) return moves + 1;
      const k = id(to, next);
      if (!seen.has(k)) { seen.add(k); queue.push([to, next, moves + 1]); }
    }
  }
  return null;
}
/** Pushes the block in `heading` from beside it, as many times as asked. */
function shove(room: Room, state: RoomState, block: number, heading: Heading, times = 1): RoomState {
  for (let i = 0; i < times; i++) {
    const at = state.blocks[block]!, behind: Cell = [at[0] - HEADINGS[heading][0], at[1] - HEADINGS[heading][1]];
    const next = push(room, state, block, heading, behind);
    if (!next) throw new Error(`block ${block} would not go ${heading} from ${key(at)}`);
    state = next;
  }
  return state;
}

describe('dream push rooms', () => {
  it('can each be walked out of, and none without moving a block', () => {
    for (const room of rooms) {
      expect(solve(room), room.plan.name).not.toBeNull();
      // With no blocks the door never opens: the knight cannot stand on a plate and in the doorway at once.
      expect(solve(room, { blocks: [], filled: new Set() }), room.plan.name).toBeNull();
    }
  });

  it('lets the knight in through the south wall, with open sky behind it for the camera, and has a lever', () => {
    for (const room of rooms) {
      expect(room.start[1], room.plan.name).toBe(room.height - 1);
      expect(room.exit[1], room.plan.name).toBe(0);
      // Straight through, in line with the road on either side.
      expect(room.exit[0], room.plan.name).toBe(room.start[0]);
      expect(room.tiles.flat().filter(t => t === 'lever'), room.plan.name).toHaveLength(1);
    }
  });

  it('opens a door while its plate is down, by a block or the knight, and shuts it again', () => {
    const [room] = rooms, plate: Cell = [3, 2];
    expect(doorOpen(room, startState(room), 'D', null)).toBe(false);
    expect(doorOpen(room, startState(room), 'D', plate)).toBe(true);
    const pushed = shove(room, startState(room), 0, 'n');
    expect(plateDown(room, pushed, 'P', null)).toBe(true);
    expect(doorOpen(room, pushed, 'D', null)).toBe(true);
    expect(doorOpen(room, shove(room, pushed, 0, 'e'), 'D', null)).toBe(false);
  });

  it('stops a block at a wall, another block, the knight and a shut door', () => {
    const [room] = rooms, state = startState(room);
    expect(push(room, state, 0, 'n', [3, 2])).toBeNull();
    expect(push(room, shove(room, state, 0, 'e', 2), 0, 'e', [4, 3])).toBeNull();
    const third = rooms[2], s3 = startState(third);
    // The side room's block (the first, row by row) cannot leave by its shut door.
    expect(shove(third, s3, 0, 'w').blocks[0]).toEqual([9, 3]);
    expect(push(third, shove(third, s3, 0, 'w'), 0, 'w', [10, 3])).toBeNull();
  });

  it('leaves a block pushed against the wall where nothing can bring it back', () => {
    const room = rooms[1], stuck = shove(room, startState(room), 0, 'e', 5);
    expect(stuck.blocks[0]).toEqual([7, 4]);
    expect(solve(room, stuck, [6, 4])).toBeNull();
  });

  it('opens the side room with the first block, and the main door only with both', () => {
    const room = rooms[2];
    let state = shove(room, startState(room), 1, 'w');
    state = shove(room, state, 1, 'n', 2);
    expect(doorOpen(room, state, 'g', null)).toBe(true);
    expect(doorOpen(room, state, 'D', null)).toBe(false);
    state = shove(room, state, 0, 'w', 4);
    state = shove(room, state, 0, 'n');
    expect(doorOpen(room, state, 'D', null)).toBe(true);
  });

  it('fills the pit with a block, which is then floor for the other', () => {
    const room = rooms[3];
    let state = shove(room, startState(room), 0, 'n');
    expect(state.blocks[0]).toBeNull();
    expect(state.filled.has('3,3')).toBe(true);
    expect(walkable(room, state, [3, 3], null)).toBe(true);
    state = shove(room, state, 1, 'e');
    state = shove(room, state, 1, 'n', 4);
    expect(state.blocks[1]).toEqual([3, 1]);
    expect(doorOpen(room, state, 'E', null)).toBe(true);
    // And the way out is not behind the block on the plate.
    expect(solve(room, state, [3, 2])).toBe(4);
  });
});
