/**
 * 環島線, the suspended railway round the whole island: one closed line, with a track either side of its middle. Heights
 * are those of the cars' floor, which hang from the beam above. Distances run the way the inner loop goes, anticlockwise
 * on a map with north up: from the White City out over the sea, then the ice, the desert, the volcano and the forest.
 */
export type StationId = 'white-city' | 'ice-town' | 'oasis' | 'hot-spring' | 'fairy-village';
export interface Station {
  readonly id: StationId;
  readonly name: string; readonly english: string;
  readonly x: number; readonly z: number;
  /** The way the inner loop leaves (radians; 0 is north, + turns west). */
  readonly yaw: number;
  /** Platform height, level with the cars' floor. */
  readonly floor: number;
  /** Which end of the platform the stairs go down from: 1 is the end the inner loop leaves by. */
  readonly stairs: 1 | -1;
}
export const STATIONS: readonly Station[] = [
  { id: 'white-city', name: '白城南門', english: 'WHITE CITY SOUTH GATE', x: -40, z: -120, yaw: 0, floor: 8, stairs: 1 },
  { id: 'ice-town', name: '冰地鎮', english: 'ICE TOWN', x: 390, z: 508, yaw: Math.PI / 2, floor: 33, stairs: -1 },
  { id: 'oasis', name: '綠洲之都', english: 'OASIS CAPITAL', x: 602, z: -62, yaw: Math.PI, floor: 13.5, stairs: -1 },
  { id: 'hot-spring', name: '溫泉鄉', english: 'HOT SPRING TOWN', x: 385, z: -459, yaw: -2.18, floor: 35, stairs: -1 },
  { id: 'fairy-village', name: '妖精村', english: 'FAIRY VILLAGE', x: 80, z: -726, yaw: -Math.PI / 2, floor: 18, stairs: 1 },
];

type Knot = readonly [x: number, z: number, floor: number];
/** Knots along a station's straight: level, so the cars stand true along the platform. */
const straight = (id: StationId): Knot[] => {
  const { x, z, yaw, floor } = STATIONS.find(s => s.id === id)!;
  return [-50, -25, 0, 25, 50].map(d => [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, floor]);
};
const KNOTS: readonly Knot[] = [
  ...straight('white-city'),
  [-60, -36, 10], [-98, -10, 12], [-138, 20, 13], [-170, 64, 14], [-182, 125, 15], [-174, 200, 20], [-148, 272, 28], [-108, 340, 36],
  [-55, 398, 39], [12, 446, 36], [95, 484, 33], [190, 505, 32], [270, 508, 33],
  ...straight('ice-town'),
  [500, 482, 34], [540, 436, 38], [542, 376, 41], [506, 300, 37], [470, 226, 33], [474, 156, 28], [502, 104, 25], [552, 48, 20],
  ...straight('oasis'),
  [602, -172, 20], [578, -240, 29], [528, -290, 33], [478, -334, 34], [456, -384, 35],
  ...straight('hot-spring'),
  [298, -524, 34], [258, -574, 28], [232, -626, 24], [204, -674, 21], [166, -710, 19],
  ...straight('fairy-village'),
  [-10, -706, 20], [-38, -654, 19], [-38, -570, 17], [-24, -480, 16], [-14, -390, 15], [-16, -300, 13], [-30, -225, 10],
];

export interface LinePoint { readonly x: number; readonly z: number; readonly floor: number; readonly yaw: number; /** Metres climbed per metre along. */ readonly grade: number }
/** Metres between points, and how many points either way a bend is eased over. */
const STEP = 2, EASE = 15;

/** Hermite through the knots, with slopes weighted by how far apart they are, so short gaps do not overshoot. */
function trace(): { points: Knot[]; length: number } {
  const n = KNOTS.length, gap = KNOTS.map((k, i) => { const next = KNOTS[(i + 1) % n]; return Math.hypot(next[0] - k[0], next[1] - k[1]); });
  const slope = KNOTS.map((k, i) => {
    const before = KNOTS[(i + n - 1) % n], after = KNOTS[(i + 1) % n], a = gap[(i + n - 1) % n], b = gap[i];
    return [0, 1, 2].map(j => ((k[j] - before[j]) / a * b + (after[j] - k[j]) / b * a) / (a + b));
  });
  // Level on both sides of a level stretch: the height never dips past its knots.
  KNOTS.forEach((k, i) => { const down = (KNOTS[(i + n - 1) % n][2] - k[2]) * (KNOTS[(i + 1) % n][2] - k[2]); if (down >= 0) slope[i][2] = 0; });
  const fine: Knot[] = [], along = [0];
  for (let i = 0; i < n; i++) for (let step = 0; step < 32; step++) {
    const t = step / 32, h = gap[i], a = KNOTS[i], b = KNOTS[(i + 1) % n], m = slope[i], q = slope[(i + 1) % n];
    const at = (j: 0 | 1 | 2) => (2 * t ** 3 - 3 * t ** 2 + 1) * a[j] + (t ** 3 - 2 * t ** 2 + t) * h * m[j] + (3 * t ** 2 - 2 * t ** 3) * b[j] + (t ** 3 - t ** 2) * h * q[j];
    fine.push([at(0), at(1), at(2)]);
  }
  fine.forEach((p, i) => { const next = fine[(i + 1) % fine.length]; along.push(along[i] + Math.hypot(next[0] - p[0], next[1] - p[1])); });
  const length = along[fine.length], count = Math.round(length / STEP), points: Knot[] = [];
  for (let i = 0, j = 0; i < count; i++) {
    const s = i * length / count;
    while (along[j + 1] <= s) j++;
    const t = (s - along[j]) / (along[j + 1] - along[j]), a = fine[j], b = fine[(j + 1) % fine.length];
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  // Rounds the bends off at the knots. The reach is shorter than a straight, so the platforms stay dead straight.
  const eased = points.map((_, i): Knot => {
    const sum = [0, 0, 0]; let total = 0;
    for (let k = -EASE; k <= EASE; k++) { const w = 1 + Math.cos(k / (EASE + 1) * Math.PI), p = points[(i + k + count) % count]; total += w; for (const j of [0, 1, 2]) sum[j] += p[j] * w; }
    return [sum[0] / total, sum[1] / total, sum[2] / total];
  });
  return { points: eased, length: eased.reduce((sum, p, i) => sum + Math.hypot(eased[(i + 1) % count][0] - p[0], eased[(i + 1) % count][1] - p[1]), 0) };
}
const TRACE = trace(), COUNT = TRACE.points.length;
export const LINE_LENGTH = TRACE.length;
const PITCH = LINE_LENGTH / COUNT;
export const wrap = (s: number): number => ((s % LINE_LENGTH) + LINE_LENGTH) % LINE_LENGTH;

/** The middle of the line so many metres along. */
export function linePoint(s: number): LinePoint {
  const f = wrap(s) / PITCH, i = Math.floor(f) % COUNT, t = f - Math.floor(f), P = TRACE.points;
  const p = P[(i + COUNT - 1) % COUNT], a = P[i], b = P[(i + 1) % COUNT], c = P[(i + 2) % COUNT];
  // The heading blends too, so a car does not turn in jerks.
  const dx = (b[0] - p[0]) * (1 - t) + (c[0] - a[0]) * t, dz = (b[1] - p[1]) * (1 - t) + (c[1] - a[1]) * t, dy = (b[2] - p[2]) * (1 - t) + (c[2] - a[2]) * t;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, floor: a[2] + (b[2] - a[2]) * t, yaw: Math.atan2(dx, dz), grade: dy / (2 * PITCH) };
}
/** Metres along the line to the middle of each platform, in the order of STATIONS. */
export const STATION_AT: readonly number[] = STATIONS.map(({ x, z }) => {
  let best = 0, near = Infinity;
  for (let s = 0; s < LINE_LENGTH; s += .25) { const p = TRACE.points[Math.round(s / PITCH) % COUNT], d = Math.hypot(p[0] - x, p[1] - z); if (d < near + 4) { const q = linePoint(s), e = Math.hypot(q.x - x, q.z - z); if (e < near) { near = e; best = s; } } }
  return best;
});
/** The shortest way along the line from `a` to `b`, positive the inner loop's way. */
export const lineGap = (a: number, b: number): number => { const d = wrap(b - a); return d > LINE_LENGTH / 2 ? d - LINE_LENGTH : d; };

/** From the middle of the line to the middle of either track. */
export const TRACK_OFFSET = 6;
/** Ground this close to the middle of the line is kept clear of trees. */
export const LINE_CLEAR = 10;
/** Metres across the ground from the middle of the line. */
export function lineDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < COUNT; i += 4) {
    const a = TRACE.points[i], b = TRACE.points[(i + 4) % COUNT], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return best;
}
/** The line as the maps draw it: once round, x and z in turn. */
export const LINE_MAP: readonly (readonly [x: number, z: number])[] = Array.from({ length: Math.ceil(LINE_LENGTH / 12) }, (_, i) => { const { x, z } = linePoint(i * 12); return [x, z]; });
