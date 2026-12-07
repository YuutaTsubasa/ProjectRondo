/**
 * The high-speed test stage: one centreline, with everything placed by distance along it (`s`, metres), offset to the
 * right of it (`d`) and height above it. Sizes follow the movement in `speedRun.ts`: a running jump covers about 26 m.
 */
/** `turn` is degrees to the right, `climb` metres; both ease in and out over the section. */
interface Section { readonly length: number; readonly turn?: number; readonly climb?: number }
const SECTIONS: readonly Section[] = [
  { length: 120 }, { length: 180, turn: 50, climb: -4 }, // start, first bend
  { length: 220, turn: -35 }, // pillars
  { length: 60 }, { length: 200, turn: -40, climb: 4 }, // beams
  { length: 130, climb: -10 }, // guards and pad, downhill
  { length: 150 }, // gap
  { length: 50, climb: 14 }, // spring
  { length: 130, turn: 45 }, { length: 120 }, // upper road, crystal crossing
  { length: 120, turn: 30 }, // far side
  { length: 170, turn: 60, climb: -16 }, { length: 170, turn: -50, climb: -20 }, // rails
  { length: 90 }, { length: 200, turn: -70, climb: -12 }, { length: 200, turn: 60, climb: -6 }, { length: 230 }, // last dash
];

export interface RoutePoint { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly slope: number }
const START_Y = 70;
const samples: RoutePoint[] = [];
{
  let x = 0, z = 0, heading = 0, y = START_Y;
  for (const { length, turn = 0, climb = 0 } of SECTIONS) {
    const h0 = heading, y0 = y;
    for (let i = 0; i < length; i++) {
      const t = i / length, ease = t * t * (3 - 2 * t);
      heading = h0 - turn * Math.PI / 180 * ease; y = y0 + climb * ease;
      samples.push({ x, y, z, heading, slope: climb * 6 * t * (1 - t) / length });
      x += Math.sin(heading); z += Math.cos(heading);
    }
    heading = h0 - turn * Math.PI / 180; y = y0 + climb;
  }
  samples.push({ x, y, z, heading, slope: 0 });
}
export const ROUTE_LENGTH = samples.length - 1;

export function routeAt(s: number): RoutePoint {
  const at = Math.max(0, Math.min(ROUTE_LENGTH, s)), i = Math.min(ROUTE_LENGTH - 1, Math.floor(at)), t = at - i, a = samples[i], b = samples[i + 1];
  const mix = (p: number, q: number) => p + (q - p) * t;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), heading: mix(a.heading, b.heading), slope: mix(a.slope, b.slope) };
}
/** World position of a route coordinate. The world is right-handed, so facing +Z the right-hand side is -X. */
export function routePosition(s: number, d: number, y: number): { x: number; y: number; z: number } {
  const p = routeAt(s);
  return { x: p.x - Math.cos(p.heading) * d, y, z: p.z + Math.sin(p.heading) * d };
}

export interface Road { readonly from: number; readonly to: number; readonly half: number }
export const ROADS: readonly Road[] = [
  { from: 0, to: 925, half: 7 }, { from: 947, to: 1064, half: 5 }, { from: 1098, to: 1240, half: 6 },
  { from: 1350, to: 1482, half: 6 }, { from: 1826, to: 2190, half: 7 }, { from: 2224, to: ROUTE_LENGTH, half: 7 },
];
/** Half-width of the road at `s`, or of the next one while crossing a gap. */
export const laneHalf = (s: number): number => (ROADS.find(r => s <= r.to) ?? ROADS[ROADS.length - 1]).half;
export const roadAt = (s: number): Road | undefined => ROADS.find(r => s >= r.from && s <= r.to);

export interface Rail { readonly from: number; readonly to: number; readonly d: number }
export const RAILS: readonly Rail[] = [-4, 0, 4].map(d => ({ from: 1478, to: 1812, d }));

/** Something to avoid between `lo` and `hi` metres above the route. A `sweep` slides from side to side that far. */
export interface Obstacle { readonly kind: 'pillar' | 'low' | 'high' | 'spike'; readonly s: number; readonly d: number; readonly half: number; readonly lo: number; readonly hi: number; readonly sweep?: number }
const pillar = (s: number, d: number, sweep?: number): Obstacle => ({ kind: 'pillar', s, d, half: 1.9, lo: 0, hi: 4, sweep });
/** Jump over it. */
const low = (s: number): Obstacle => ({ kind: 'low', s, d: 0, half: 7, lo: 0, hi: 1 });
/** Slide under it. */
const high = (s: number): Obstacle => ({ kind: 'high', s, d: 0, half: 7, lo: 1.15, hi: 3.1 });
const spike = (s: number, d: number): Obstacle => ({ kind: 'spike', s, d, half: 1, lo: 0, hi: 1.1 });
export const OBSTACLES: readonly Obstacle[] = [
  pillar(320, 0), pillar(365, -4.6), pillar(365, 0), pillar(410, 4.6), pillar(410, 0), pillar(465, 0, 4.6),
  low(555), high(620), low(690), high(745),
  spike(1545, 0), spike(1605, -4), spike(1605, 0), spike(1665, 4), spike(1665, 0), spike(1725, -4), spike(1725, 4),
  pillar(1915, -3.5), pillar(1965, 3.5), low(2030), high(2095), pillar(2275, 0, 4.6),
];
export const obstacleOffset = (o: Obstacle, time: number): number => o.d + (o.sweep ? o.sweep * Math.sin(time * 1.5) : 0);

/** Guards stand on the road; crystals hang over the gap. Both can be homed on. */
export interface Target { readonly kind: 'guard' | 'crystal'; readonly s: number; readonly d: number; readonly y: number }
const guard = (s: number, d: number): Target => ({ kind: 'guard', s, d, y: 1 });
const crystal = (s: number, d: number): Target => ({ kind: 'crystal', s, d, y: 3.4 });
export const TARGETS: readonly Target[] = [
  guard(815, -3), guard(815, 0), guard(815, 3), guard(850, -2), guard(850, 2),
  crystal(1254, 0), crystal(1271, 1.5), crystal(1288, -1.5), crystal(1305, 1.5), crystal(1322, -1.5), crystal(1339, 0),
  guard(1425, -2), guard(1425, 2), guard(2340, -4), guard(2340, 0), guard(2340, 4),
];

/** A spring throws the knight on along the route: `up` and `forward` are the speeds it gives. */
export interface Spring { readonly s: number; readonly half: number; readonly up: number; readonly forward: number }
export const SPRINGS: readonly Spring[] = [{ s: 1060, half: 5, up: 38, forward: 36 }];
export interface Pad { readonly s: number; readonly half: number }
export const PADS: readonly Pad[] = [{ s: 885, half: 2.5 }, { s: 2150, half: 7 }];

export interface Shard { readonly s: number; readonly d: number; readonly y: number }
const line = (from: number, count: number, d: number, to = d): Shard[] => Array.from({ length: count }, (_, i) => ({ s: from + i * 6, d: d + (to - d) * i / Math.max(1, count - 1), y: 1 }));
export const SHARDS: readonly Shard[] = [
  ...line(90, 12, 0), ...line(200, 12, -3, 3), ...line(345, 4, 4.6), ...line(392, 4, -4.6), ...line(490, 8, 0), ...line(640, 6, 0), ...line(765, 6, 0),
  ...line(960, 10, 0), ...line(1130, 14, 0), ...line(1365, 8, 0), ...line(1490, 7, 0), ...line(1590, 5, 4), ...line(1650, 5, -4), ...line(1712, 5, 0),
  ...line(1840, 10, 0), ...line(1985, 6, 0), ...line(2050, 6, 0), ...line(2230, 5, 0), ...line(2300, 5, 0), ...line(2360, 10, 0),
];
export const CHECKPOINTS: readonly number[] = [4, 280, 520, 775, 955, 1110, 1360, 1845, 2232];
export const GOAL = ROUTE_LENGTH - 70;

/** One line per move, shown the first time it is needed. */
export type Move = 'run' | 'boost' | 'dodge' | 'jump' | 'slide' | 'smash' | 'homing' | 'rail';
export const HINTS: readonly { readonly s: number; readonly move: Move }[] = [
  { s: 0, move: 'run' }, { s: 80, move: 'boost' }, { s: 265, move: 'dodge' }, { s: 500, move: 'jump' },
  { s: 565, move: 'slide' }, { s: 760, move: 'smash' }, { s: 1180, move: 'homing' }, { s: 1440, move: 'rail' },
];
