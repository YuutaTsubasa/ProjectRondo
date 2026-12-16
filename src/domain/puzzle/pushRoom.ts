/**
 * The push-block rooms of the White City's dream: slow rooms the knight walks round, between the dash's runs.
 *
 * A room is a grid drawn as text, north at the top, one character a cell:
 * `#` wall, `.` floor, `S` where the knight comes in, `B`/`C` a block on the floor, a lower-case letter or `P` a plate,
 * `D`/`E`/`g` a door, `R` the reset lever (a post), `_` a pit. A block is pushed a cell at a time and never pulled;
 * a plate is down while a block or the knight stands on it; a door is open while its plates are down (all of them, or
 * any one of them), or while something stands in its doorway. A block pushed into a pit falls and fills it, and the
 * pit is floor from then on.
 */
export type Cell = readonly [col: number, row: number];
export type Heading = 'n' | 'e' | 's' | 'w';
export const HEADINGS: Readonly<Record<Heading, Cell>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** Which plates hold a door open: all of them or any one. */
export interface Link { readonly door: string; readonly plates: string; readonly any?: true }
export interface RoomPlan {
  /** The checkpoint-style name shown on entering. */
  readonly name: string;
  readonly rows: readonly string[];
  readonly links: readonly Link[];
  /** The door the room is left by. */
  readonly exit: string;
}

export type Tile = 'wall' | 'floor' | 'pit' | 'door' | 'plate' | 'lever';
export interface Room {
  readonly plan: RoomPlan;
  readonly width: number; readonly height: number;
  readonly tiles: readonly (readonly Tile[])[];
  /** The letter of each door or plate cell, keyed by `key(cell)`. */
  readonly marks: ReadonlyMap<string, string>;
  readonly start: Cell;
  readonly exit: Cell;
  readonly blocks: readonly Cell[];
}
/** Where each block is, or null once it has fallen into a pit, and which pits are filled. */
export interface RoomState { readonly blocks: readonly (Cell | null)[]; readonly filled: ReadonlySet<string> }

export const key = ([c, r]: Cell): string => `${c},${r}`;
const same = (a: Cell | null, b: Cell | null) => a !== null && b !== null && a[0] === b[0] && a[1] === b[1];
const isPlate = (ch: string) => ch === 'P' || (ch >= 'a' && ch <= 'f') || ch === 'p';

export function parseRoom(plan: RoomPlan): Room {
  const marks = new Map<string, string>(), blocks: Cell[] = [];
  let start: Cell | null = null, exit: Cell | null = null;
  const width = Math.max(...plan.rows.map(r => r.length));
  const tiles = plan.rows.map((row, r) => Array.from({ length: width }, (_, c): Tile => {
    const ch = row[c] ?? '#', cell: Cell = [c, r];
    if (ch === '#') return 'wall';
    if (ch === '_') return 'pit';
    if (ch === 'R') return 'lever';
    if (ch === 'D' || ch === 'E' || ch === 'g') { marks.set(key(cell), ch); if (ch === plan.exit) exit = cell; return 'door'; }
    if (isPlate(ch)) { marks.set(key(cell), ch); return 'plate'; }
    if (ch === 'S') start = cell;
    if (ch === 'B' || ch === 'C') blocks.push(cell);
    return 'floor';
  }));
  if (!start || !exit) throw new Error(`room ${plan.name} needs an S and its exit ${plan.exit}`);
  return { plan, width, height: tiles.length, tiles, marks, start, exit, blocks };
}

export const startState = (room: Room): RoomState => ({ blocks: room.blocks, filled: new Set() });
export const tileAt = (room: Room, [c, r]: Cell): Tile => room.tiles[r]?.[c] ?? 'wall';
export const blockAt = (state: RoomState, cell: Cell): number => state.blocks.findIndex(b => same(b, cell));
const cellsMarked = (room: Room, letter: string): Cell[] =>
  [...room.marks].filter(([, ch]) => ch === letter).map(([k]) => k.split(',').map(Number) as unknown as Cell);

/** Whether a plate is down: a block or the knight is on it. */
export function plateDown(room: Room, state: RoomState, letter: string, knight: Cell | null): boolean {
  return cellsMarked(room, letter).some(cell => same(cell, knight) || blockAt(state, cell) >= 0);
}
/** Whether a door is open: its plates are down, or something stands in its doorway and holds it. */
export function doorOpen(room: Room, state: RoomState, letter: string, knight: Cell | null): boolean {
  const link = room.plan.links.find(l => l.door === letter);
  const pressed = link ? [...link.plates].map(p => plateDown(room, state, p, knight)) : [false];
  if (link?.any ? pressed.some(Boolean) : pressed.every(Boolean)) return true;
  return cellsMarked(room, letter).some(cell => same(cell, knight) || blockAt(state, cell) >= 0);
}

/** Whether something can stand in a cell: not a wall, a lever, an open pit or a shut door. */
function open(room: Room, state: RoomState, cell: Cell, knight: Cell | null): boolean {
  const tile = tileAt(room, cell);
  if (tile === 'wall' || tile === 'lever') return false;
  if (tile === 'pit') return state.filled.has(key(cell));
  if (tile === 'door') return doorOpen(room, state, room.marks.get(key(cell))!, knight);
  return true;
}
/** Whether the knight can walk into a cell. */
export const walkable = (room: Room, state: RoomState, cell: Cell, knight: Cell | null): boolean =>
  open(room, state, cell, knight) && blockAt(state, cell) < 0;

/**
 * Pushes a block a cell along `heading`, or returns null when it will not go: a wall, a lever, a shut door, another
 * block or the knight in the way. Into an open pit it falls, and fills it.
 */
export function push(room: Room, state: RoomState, block: number, heading: Heading, knight: Cell | null): RoomState | null {
  const from = state.blocks[block];
  if (!from) return null;
  const [dc, dr] = HEADINGS[heading], to: Cell = [from[0] + dc, from[1] + dr], tile = tileAt(room, to);
  if (same(to, knight) || blockAt(state, to) >= 0) return null;
  const blocks = state.blocks.slice();
  if (tile === 'pit' && !state.filled.has(key(to))) {
    blocks[block] = null;
    return { blocks, filled: new Set([...state.filled, key(to)]) };
  }
  // The block leaves its cell first, so a door it stood in and held does not count it any more.
  blocks[block] = null;
  if (!open(room, { ...state, blocks }, to, knight)) return null;
  blocks[block] = to;
  return { blocks, filled: state.filled };
}

/** The heading from one cell to the next one beside it, or null if they are not side by side. */
export function headingBetween(from: Cell, to: Cell): Heading | null {
  const dc = to[0] - from[0], dr = to[1] - from[1];
  return (Object.keys(HEADINGS) as Heading[]).find(h => HEADINGS[h][0] === dc && HEADINGS[h][1] === dr) ?? null;
}

/**
 * The four rooms, after the grey-box plan: each teaches one thing and then turns it.
 * 1 a plate holds a door open while something stands on it, and a block can stand there for you;
 * (every room has a lever, for a block pushed where it cannot come back from)
 * 2 a block pushed against a wall cannot be pulled back, and the lever puts the room back;
 * 3 one plate opens a side door to the second block the main door needs;
 * 4 a block pushed into the pit makes the way across for the other.
 */
export const DREAM_ROOMS: readonly RoomPlan[] = [
  {
    name: '水門', exit: 'D', links: [{ door: 'D', plates: 'P' }], rows: [
      '##D####',
      '#.....#',
      '#..P..#',
      '#..B..#',
      '#....R#',
      '#S#####',
    ],
  },
  {
    name: '柱廳', exit: 'D', links: [{ door: 'D', plates: 'P' }], rows: [
      '#######D#',
      '#.......#',
      '#.#...P.#',
      '#.......#',
      '#.B.....#',
      '#R......#',
      '###S#####',
    ],
  },
  {
    name: '側室', exit: 'D', links: [{ door: 'D', plates: 'ab' }, { door: 'g', plates: 'a', any: true }], rows: [
      '####D########',
      '#.......#####',
      '#.a...b.#...#',
      '#.......g.C.#',
      '#..B....#...#',
      '#R......#####',
      '####S########',
    ],
  },
  {
    // The exit stands off to the side of the plate: a block on the plate would otherwise stand in the way out.
    name: '斷廊', exit: 'E', links: [{ door: 'E', plates: 'p' }], rows: [
      '#####E#',
      '#..p..#',
      '#.....#',
      '#_____#',
      '#..B..#',
      '#.C..R#',
      '#.....#',
      '###S###',
    ],
  },
];
