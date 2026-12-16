import { HEADINGS, blockAt, key, push, walkable, type Cell, type Heading, type Room, type RoomState } from '../../../src/domain/puzzle/pushRoom';
import { knightCell } from '../../../src/domain/puzzle/roomWalk';
import { NO_INPUT, stepSpeedRun, type SpeedRun } from '../../../src/domain/speed/speedRun';

/** The fewest steps and pushes from the knight at `from` into the room's exit doorway, or null if there is no way. */
export function solvePath(room: Room, state: RoomState, from: Cell): Heading[] | null {
  const id = (k: Cell, s: RoomState) => `${key(k)}|${s.blocks.map(b => b ? key(b) : '-').join(';')}`;
  const seen = new Set([id(from, state)]), queue: [Cell, RoomState, Heading[]][] = [[from, state, []]];
  while (queue.length) {
    const [knight, s, path] = queue.shift()!;
    for (const h of Object.keys(HEADINGS) as Heading[]) {
      const to: Cell = [knight[0] + HEADINGS[h][0], knight[1] + HEADINGS[h][1]], block = blockAt(s, to);
      let next = s;
      if (block >= 0) { const pushed = push(room, s, block, h, knight); if (!pushed) continue; next = pushed; }
      if (!walkable(room, next, to, knight)) continue;
      if (to[0] === room.exit[0] && to[1] === room.exit[1]) return [...path, h];
      const k = id(to, next);
      if (!seen.has(k)) { seen.add(k); queue.push([to, next, [...path, h]]); }
    }
  }
  return null;
}

/**
 * Plays the room the run is in with the stick alone, as a player would: each step of the solution is walked until the
 * knight stands in the middle of the next cell, a push by leaning on the block until it goes. Then out of the exit.
 */
export function walkThrough(run: SpeedRun, limit = 120 * 120): void {
  const n = run.room!, room = run.stage.doors[n].room, path = solvePath(room, run.roomStates[n], knightCell(run.walker!));
  if (!path) throw new Error(`no way through ${room.plan.name}`);
  let steps = 0;
  const go = (h: Heading) => {
    const v = run.walker!.view, [dc, dr] = HEADINGS[h];
    stepSpeedRun(run, { ...NO_INPUT, x: dc * v, y: -dr * v }, 1 / 120);
    if (++steps > limit) throw new Error(`stuck in ${room.plan.name} going ${h} at ${run.walker && key(knightCell(run.walker))}`);
  };
  for (const h of path) {
    const [c, r] = knightCell(run.walker!), to: Cell = [c + HEADINGS[h][0], r + HEADINGS[h][1]];
    for (;;) {
      const w = run.walker;
      if (!w || (Math.abs(w.x - to[0] - .5) < .08 && Math.abs(w.z - to[1] - .5) < .08)) break;
      go(h);
    }
  }
  while (run.room === n) go('n');
}
