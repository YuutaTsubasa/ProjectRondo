import { HEADINGS, blockAt, push, startState, walkable, type Cell, type Heading, type Room, type RoomState } from './pushRoom';

/**
 * The knight on foot in a push-block room, which lies on the route itself: the road stops at the room's entrance and
 * goes on past its exit, so the knight runs into a room and out of it again without the stage ever leaving the screen.
 *
 * Positions are in cells, `x` east along a row and `z` south down the plan, a cell's middle at +.5. The camera looks
 * the way the knight came in: north from the entrance, south from the exit; the stick is read the way the camera looks.
 */
export const ROOM_CELL = 2.5;
/**
 * Cells a second running and boosting (a room is run through, not crept round), how fast the knight gets up to speed
 * on foot and on a boost and stops, how near (in cells) its middle comes to a wall, and the time a block takes.
 */
export const ROOM_RUN = 5.6, ROOM_BOOST = 12;
const SPEED_UP = 26, BOOST_UP = 70, SLOW_DOWN = 40, RADIUS = .3, SLIDE = .18;
/** Seconds the knight leans on a block before it goes, and how near the lever the sword reaches. */
const PUSH_HOLD = .25, LEVER_REACH = 1.45;
/** How far past a cell's edge, in cells, the knight's middle may be and still mean to push the block in front of it. */
const PUSH_OFF = .15;

export interface Walker {
  x: number; z: number;
  /** Facing, in radians from north toward east. */
  face: number;
  /** Cells a second, for the legs. */
  speed: number;
  /** 1 when the camera looks north (come in by the entrance), -1 south (by the exit). */
  readonly view: 1 | -1;
  hold: number;
  /** A block on its way to the next cell, or into a pit (`to` is then the pit). */
  slide: { readonly block: number; readonly from: Cell; readonly to: Cell; readonly pit: boolean; t: number } | null;
}
export type RoomWay = 'entrance' | 'exit';
export interface WalkStep { readonly state: RoomState; readonly out: RoomWay | null; readonly pushed: boolean; readonly reset: boolean }

export const roomDepth = (room: Room): number => room.height * ROOM_CELL;
export const knightCell = (w: Walker): Cell => [Math.floor(w.x), Math.floor(w.z)];

/** In by the entrance or the exit, still running at `speed` cells a second (up to a boost's). */
export function enterRoom(room: Room, by: RoomWay, speed = 0): Walker {
  const [c, r] = by === 'entrance' ? room.start : room.exit;
  return { x: c + .5, z: r + .5, face: by === 'entrance' ? 0 : Math.PI, speed: Math.min(ROOM_BOOST, speed), view: by === 'entrance' ? 1 : -1, hold: 0, slide: null };
}

/** Where a room position is along the route: metres past the entrance (`along`) and to the right of the road (`across`). */
export function roomToRoute(room: Room, x: number, z: number): { along: number; across: number } {
  return { along: (room.height - z) * ROOM_CELL, across: (x - room.start[0] - .5) * ROOM_CELL };
}

export function stepWalk(room: Room, state: RoomState, w: Walker, stick: { readonly x: number; readonly y: number; readonly boost?: boolean }, strike: boolean, dt: number): WalkStep {
  let pushed = false, reset = false;
  if (w.slide && (w.slide.t += dt / SLIDE) >= 1) w.slide = null;

  // The stick, turned the way the camera looks.
  const length = Math.min(1, Math.hypot(stick.x, stick.y)), steering = length > .15, boost = !!stick.boost;
  // A boost runs on as it does on the road: flat out, the way the stick points or, let go, the way the knight faces.
  const target = boost ? ROOM_BOOST : steering ? ROOM_RUN * length : 0;
  w.speed += Math.max(-SLOW_DOWN * dt, Math.min((boost ? BOOST_UP : SPEED_UP) * dt, target - w.speed));
  // Let go, the knight runs on the way it faces: a moment before it stops, or for as long as it boosts.
  const dx = steering ? stick.x * w.view : Math.sin(w.face), dz = steering ? -stick.y * w.view : -Math.cos(w.face);
  if (w.speed > 0) {
    const n = Math.hypot(dx, dz), x = w.x, z = w.z;
    if (steering) w.face = Math.atan2(dx, -dz);
    const here = knightCell(w), blocked = (c: number, r: number) => blocks(room, state, w, here, c, r);
    w.x = slideAxis(w.x, dx / n * w.speed * dt, w.z, blocked);
    w.z = slideAxis(w.z, dz / n * w.speed * dt, w.x, (a, b) => blocked(b, a));
    // Up against a wall, the legs slow to what the knight still makes good.
    if (dt > 0) w.speed = Math.min(w.speed, Math.hypot(w.x - x, w.z - z) / dt + .5);

    // Leaning on a block, square on, pushes it once the lean has lasted. Half a cell to one side of it, the knight
    // steps across to line up behind it first; only clipping its corner, the knight steps clear and runs on past it.
    const heading = squareOn(dx, dz, length), lean = heading && !w.slide ? leaningOn(room, state, w, heading, blocked) : null;
    if (heading && lean) {
      const { cell, next, block, lateral } = lean, middle = lateral === 'x' ? cell[0] + .5 : cell[1] + .5;
      w[lateral] += Math.max(-ROOM_RUN * dt, Math.min(ROOM_RUN * dt, middle - w[lateral]));
      if (Math.abs(middle - w[lateral]) < .15) w.hold += dt;
      if (w.hold >= PUSH_HOLD) {
        const moved = push(room, state, block, heading, cell);
        if (moved) {
          const to: Cell = [next[0] + HEADINGS[heading][0], next[1] + HEADINGS[heading][1]];
          w.slide = { block, from: next, to, pit: moved.blocks[block] === null, t: 0 };
          state = moved; pushed = true;
        }
        w.hold = moved ? 0 : -Infinity;
      }
    } else {
      w.hold = 0;
      if (heading && !w.slide) roundCorner(w, heading, ROOM_RUN * dt, blocked);
    }
  } else w.hold = 0;

  // The sword on the lever puts every block back. One standing where a block comes back to steps back to the door.
  const lever = room.tiles.flatMap((row, r) => row.map((t, c) => t === 'lever' ? [c + .5, r + .5] : null)).find(Boolean);
  if (strike && lever && Math.hypot(w.x - lever[0], w.z - lever[1]) < LEVER_REACH) {
    state = startState(room); w.slide = null; reset = true;
    if (blockAt(state, knightCell(w)) >= 0) { w.x = room.start[0] + .5; w.z = room.start[1] + .5; }
  }

  const out: RoomWay | null = w.z > room.height + .2 ? 'entrance' : w.z < -.2 ? 'exit' : null;
  return { state, out, pushed, reset };
}

/** Whether the knight may not stand in a cell: past the entrance and exit only their own doorways lead on. */
function blocks(room: Room, state: RoomState, w: Walker, here: Cell, c: number, r: number): boolean {
  if (r < 0) return c !== room.exit[0];
  if (r >= room.height) return c !== room.start[0];
  if (w.slide && ((w.slide.from[0] === c && w.slide.from[1] === r) || (!w.slide.pit && w.slide.to[0] === c && w.slide.to[1] === r))) return true;
  return !walkable(room, state, [c, r], here);
}

/**
 * Moves along one axis and stops short of any blocked cell the knight's square would reach into. `blocked(a, b)` takes
 * the cell along this axis first.
 */
function slideAxis(at: number, by: number, other: number, blocked: (a: number, b: number) => boolean): number {
  if (by === 0) return at;
  const to = at + by, lead = to + Math.sign(by) * RADIUS, cell = Math.floor(lead);
  for (let b = Math.floor(other - RADIUS + 1e-6); b <= Math.floor(other + RADIUS - 1e-6); b++) {
    if (cell !== Math.floor(at + Math.sign(by) * RADIUS) && blocked(cell, b)) return by > 0 ? cell - RADIUS - 1e-4 : cell + 1 + RADIUS + 1e-4;
  }
  return to;
}

/**
 * The block the knight leans on going `heading`: the one in front of its own cell, or of the cell beside it when its
 * middle is as good as between the two, if it can step across into that one. With the cell it pushes from, and the axis it lines up on.
 */
function leaningOn(room: Room, state: RoomState, w: Walker, heading: Heading, blocked: (c: number, r: number) => boolean) {
  const [hx, hz] = HEADINGS[heading], lateral = hx === 0 ? 'x' as const : 'z' as const, at = w[lateral], own = Math.floor(at);
  for (const side of [own, at - own > .5 ? own + 1 : own - 1]) {
    const cell: Cell = lateral === 'x' ? [side, Math.floor(w.z)] : [Math.floor(w.x), side], next: Cell = [cell[0] + hx, cell[1] + hz];
    if (Math.abs(at - side - .5) > .5 + PUSH_OFF || (side !== own && blocked(cell[0], cell[1]))) continue;
    const block = blockAt(state, next);
    if (block >= 0 && touching(w, next, heading)) return { cell, next, block, lateral };
  }
  return null;
}

/** Going `heading` with the way ahead of its own cell clear, steps the knight off a corner its body catches on. */
function roundCorner(w: Walker, heading: Heading, by: number, blocked: (c: number, r: number) => boolean): void {
  const [hx, hz] = HEADINGS[heading], lateral = hx === 0 ? 'x' as const : 'z' as const, own = Math.floor(w[lateral]), from = w[lateral] - own;
  const side = from < RADIUS ? -1 : from > 1 - RADIUS ? 1 : 0;
  if (!side) return;
  const ahead = (lane: number): Cell => lateral === 'x' ? [lane, Math.floor(w.z) + hz] : [Math.floor(w.x) + hx, lane];
  const front = ahead(own), beside = ahead(own + side);
  if (blocked(front[0], front[1]) || !blocked(beside[0], beside[1]) || !touching(w, beside, heading)) return;
  const clear = side < 0 ? RADIUS + 1e-4 : 1 - RADIUS - 1e-4;
  w[lateral] = own + from + Math.max(-by, Math.min(by, clear - from));
}

/** The heading the stick points along, if it points nearly straight along one. */
function squareOn(dx: number, dz: number, length: number): Heading | null {
  if (length < .5) return null;
  const n = Math.hypot(dx, dz), x = dx / n, z = dz / n;
  if (Math.abs(x) > .8) return x > 0 ? 'e' : 'w';
  if (Math.abs(z) > .8) return z > 0 ? 's' : 'n';
  return null;
}
/** Whether the knight is up against a cell's near face. */
function touching(w: Walker, cell: Cell, heading: Heading): boolean {
  const gap = heading === 'e' ? cell[0] - w.x : heading === 'w' ? w.x - (cell[0] + 1) : heading === 's' ? cell[1] - w.z : w.z - (cell[1] + 1);
  return gap <= RADIUS + .03;
}
