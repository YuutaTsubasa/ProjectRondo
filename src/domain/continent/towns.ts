import { CONTINENT_ROADS, TOWNS, townGround, type Town, type TownId } from './continent';
import { walkGridOver, type WalkGrid } from '../city/cityWalks';
import type { Home } from '../city/townsfolk';

/**
 * A building plot: what stands there, where, which way its front faces (radians, 0 = north, +X turns west), its
 * footprint, and its front step, where a letter is left.
 */
export interface TownLot {
  readonly kind: 'house' | 'post';
  readonly x: number; readonly z: number; readonly yaw: number;
  readonly width: number; readonly depth: number;
  readonly door: { readonly x: number; readonly z: number };
}

/** Footprints in metres: across the front, and front to back. */
export const HOUSE_SIZE = { width: 7, depth: 6 } as const, POST_SIZE = { width: 8, depth: 6.5 } as const;
/** The step a letter is left on stands this far in front of the wall: clear of it for the walk grid's margin. */
const STEP_OUT = 2;
/**
 * Rings of houses round the square, as fractions of the town's radius: a ring street runs between each pair.
 * Each ring holds as many houses as fit at one every LOT_ARC metres along it.
 */
const RINGS = [.42, .62, .82] as const, LOT_ARC = 13;
/** What stands in each town's square, as circles (offset from the middle, radius) no house may cover. */
export const TOWN_SQUARES: Readonly<Record<TownId, readonly (readonly [dx: number, dz: number, r: number])[]>> = {
  'fairy-village': [[0, 0, 11]],
  'hot-spring': [[0, 0, 14]],
  oasis: [[0, 0, 16], [0, 22, 15]],
  'ice-town': [[0, 0, 8]],
};
/** Where the oasis palace stands, from the middle of the town: on the pond's north side. */
export const OASIS_PALACE = { dz: 22, width: 26, depth: 16 } as const;

/** Directions (radians) in which roads leave a town: no house stands across them. */
export function townExits(town: Town): number[] {
  const exits: number[] = [];
  for (const { path } of CONTINENT_ROADS) for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i];
    if (Math.hypot(x - town.x, z - town.z) > 1) continue;
    for (const j of [i - 1, i + 1]) if (path[j]) exits.push(Math.atan2(path[j][0] - town.x, path[j][1] - town.z));
  }
  return exits;
}
const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** The step in front of a plot whose middle is at (x, z), facing `yaw`. */
const stepOf = (x: number, z: number, yaw: number, depth: number) => ({ x: x + Math.sin(yaw) * (depth / 2 + STEP_OUT), z: z + Math.cos(yaw) * (depth / 2 + STEP_OUT) });
const plot = (kind: TownLot['kind'], x: number, z: number, yaw: number): TownLot => {
  const { width, depth } = kind === 'post' ? POST_SIZE : HOUSE_SIZE;
  return { kind, x, z, yaw, width, depth, door: stepOf(x, z, yaw, depth) };
};

const LOTS = new Map<TownId, TownLot[]>();
/**
 * Houses in rings round the town square, facing in, leaving the roads open and the square clear. The first plot
 * of the inner ring beside the first road in is the post office, so arriving travellers pass it.
 */
export function townLots(town: Town): TownLot[] {
  const known = LOTS.get(town.id);
  if (known) return known;
  const exits = townExits(town), lots: TownLot[] = [];
  RINGS.forEach((ring, k) => {
    const r = town.radius * ring, count = Math.floor(2 * Math.PI * r / LOT_ARC);
    for (let i = 0; i < count; i++) {
      const angle = (i + (k % 2 ? .5 : 0)) / count * Math.PI * 2;
      if (exits.some(e => gap(angle, e) < 9 / r + .18)) continue;
      const x = town.x + Math.sin(angle) * r, z = town.z + Math.cos(angle) * r;
      if (TOWN_SQUARES[town.id].some(([dx, dz, clear]) => Math.hypot(x - town.x - dx, z - town.z - dz) < clear + 5)) continue;
      lots.push(plot('house', x, z, angle + Math.PI));
    }
  });
  if (exits.length) {
    const inner = lots.filter(l => Math.hypot(l.x - town.x, l.z - town.z) < town.radius * .5);
    const toward = (l: TownLot) => gap(Math.atan2(l.x - town.x, l.z - town.z), exits[0]);
    const post = inner.sort((a, b) => toward(a) - toward(b))[0];
    if (post) lots[lots.indexOf(post)] = plot('post', post.x, post.z, post.yaw);
  }
  LOTS.set(town.id, lots);
  return lots;
}
/** Each town's post office counter: the step in front of it, on the town's ground. */
export const TOWN_POST_OFFICES: Readonly<Record<TownId, { x: number; y: number; z: number }>> = Object.fromEntries(TOWNS.map(town => {
  const post = townLots(town).find(l => l.kind === 'post')!;
  return [town.id, { x: post.door.x, y: townGround(town), z: post.door.z }];
})) as Record<TownId, { x: number; y: number; z: number }>;
/** The town's homes, as their front steps: where letters go. */
export const townHomes = (town: Town): Home[] => townLots(town).filter(l => l.kind === 'house').map(l => l.door);

/** Whether a point is inside a plot's footprint, grown by `margin`. */
export function inLot(lot: TownLot, x: number, z: number, margin = 0): boolean {
  const dx = x - lot.x, dz = z - lot.z, c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  // The plot's own axes: `across` along its front, `ahead` out of its front.
  const across = dx * c - dz * s, ahead = dx * s + dz * c;
  return Math.abs(across) <= lot.width / 2 + margin && Math.abs(ahead) <= lot.depth / 2 + margin;
}

const GRIDS = new Map<TownId, WalkGrid>();
/**
 * Where the knight can walk in a town, for a letter round's routes: one-metre cells over its level ground, out to
 * a little past its edge, round every house and whatever stands in the square.
 */
export function townWalkGrid(town: Town): WalkGrid {
  const known = GRIDS.get(town.id);
  if (known) return known;
  const reach = Math.ceil(town.radius + 6), minX = Math.floor(town.x - reach), minZ = Math.floor(town.z - reach), size = reach * 2;
  const ground = townGround(town), lots = townLots(town), raw = new Float32Array(size * size).fill(NaN);
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    const x = minX + c + .5, z = minZ + r + .5;
    if (Math.hypot(x - town.x, z - town.z) > town.radius + 4) continue;
    if (lots.some(l => inLot(l, x, z, .5))) continue;
    if (TOWN_SQUARES[town.id].some(([dx, dz, clear]) => Math.hypot(x - town.x - dx, z - town.z - dz) < clear)) continue;
    raw[r * size + c] = ground;
  }
  const grid = walkGridOver(minX, minZ, size, size, raw);
  GRIDS.set(town.id, grid);
  return grid;
}
/** The town a point is in, if any: within its radius. */
export const townAt = (x: number, z: number): Town | undefined => TOWNS.find(t => Math.hypot(x - t.x, z - t.z) <= t.radius);
