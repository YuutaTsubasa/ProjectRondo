import { CITY_BOUNDS, CITY_CLIFFS, CITY_DECKS, CITY_LOTS, CITY_MARKERS, CITY_SQUARES, CITY_STREETS, CITY_TERRACES, CITY_TOWERS, FOUNDATION_Y, circle, cityTerrainHeight, deckHeight, insideOutline, type CityDeck, type DeckPoint, type PlanPoint } from '../../domain/city/cityPlan';
import { FIELD_EDGE_Z, MEADOW_BOUNDS } from '../../domain/region/meadow';

export type P3 = readonly [x: number, y: number, z: number];
export type Rgb = readonly [number, number, number];
/** Flat-shaded triangles, wound so each face's geometric normal points out of the solid. */
export interface Triangles { readonly positions: number[]; readonly normals: number[]; readonly colors: number[] }
export const triangles = (): Triangles => ({ positions: [], normals: [], colors: [] });

export const PAVING: Record<number, Rgb> = { 0: [.80, .77, .69], 2: [.83, .79, .70], 6: [.79, .73, .60], 12: [.73, .66, .51], 15: [.86, .76, .53], 21: [.86, .76, .53], 30: [.86, .85, .91], 36: [.75, .73, .87], 46: [.86, .85, .91] };
export const COLORS = {
  wall: [.62, .60, .56], rock: [.43, .42, .39], street: [.93, .91, .85], steps: [.91, .81, .57], lot: [.76, .67, .52], palace: [.50, .56, .77], spire: [.22, .29, .52],
  white: [.90, .90, .91], parapet: [.70, .70, .72], wood: [.55, .42, .28], grass: [.36, .47, .27], steep: [.46, .45, .38], sand: [.66, .61, .47],
  stage: [.86, .36, .08], parlor: [.60, .16, .46],
} as const;

/** Adds one triangle facing `out`; the caller need not care about vertex order. */
export function face(into: Triangles, a: P3, b: P3, c: P3, out: P3, color: Rgb): void {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], length = Math.hypot(...n);
  if (length < 1e-9) return;
  const sign = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1;
  into.positions.push(...a, ...(sign < 0 ? [...c, ...b] : [...b, ...c]));
  for (let i = 0; i < 3; i++) { into.normals.push(...n.map(value => value / length * sign)); into.colors.push(...color, 1); }
}
export const quad = (into: Triangles, a: P3, b: P3, c: P3, d: P3, out: P3, color: Rgb) => { face(into, a, b, c, out, color); face(into, a, c, d, out, color); };
export const signedArea = (o: readonly PlanPoint[]) => o.reduce((sum, [x, z], i) => { const [nx, nz] = o[(i + 1) % o.length]; return sum + x * nz - nx * z; }, 0) / 2;

/** Ear clipping for the plan's small simple outlines. */
export function triangulate(outline: readonly PlanPoint[]): [PlanPoint, PlanPoint, PlanPoint][] {
  const rest = signedArea(outline) > 0 ? [...outline] : [...outline].reverse(), result: [PlanPoint, PlanPoint, PlanPoint][] = [];
  const cross = (a: PlanPoint, b: PlanPoint, c: PlanPoint) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (rest.length > 3) {
    const ear = rest.findIndex((b, i) => {
      const a = rest[(i + rest.length - 1) % rest.length], c = rest[(i + 1) % rest.length];
      return cross(a, b, c) > 1e-9 && !rest.some(p => p !== a && p !== b && p !== c && cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0);
    });
    if (ear < 0) throw new Error('Outline is not a simple polygon');
    result.push([rest[(ear + rest.length - 1) % rest.length], rest[ear], rest[(ear + 1) % rest.length]]);
    rest.splice(ear, 1);
  }
  return [...result, [rest[0], rest[1], rest[2]]];
}
export const cap = (into: Triangles, outline: readonly PlanPoint[], y: number, color: Rgb) => {
  for (const [a, b, c] of triangulate(outline)) face(into, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [0, 1, 0], color);
};
export function walls(into: Triangles, top: readonly PlanPoint[], topY: number, foot: readonly PlanPoint[], footY: number, color: Rgb): void {
  // A roof narrows to a ridge or a point, so either outline may have no area, or an edge no length.
  const turn = Math.sign(signedArea(top)) || Math.sign(signedArea(foot));
  top.forEach((a, i) => {
    const j = (i + 1) % top.length, b = top[j], c = foot[j], d = foot[i], [p, q] = a[0] === b[0] && a[1] === b[1] ? [d, c] : [a, b];
    quad(into, [a[0], topY, a[1]], [b[0], topY, b[1]], [c[0], footY, c[1]], [d[0], footY, d[1]], [(q[1] - p[1]) * turn, 0, (p[0] - q[0]) * turn], color);
  });
}
export function prism(into: Triangles, outline: readonly PlanPoint[], from: number, to: number, top: Rgb, side: Rgb): void {
  cap(into, outline, to, top); walls(into, outline, to, outline, from, side);
}

/** Mitred left/right edges of a centreline. */
function deckEdges(line: readonly (DeckPoint | PlanPoint)[], half: number): { left: PlanPoint; right: PlanPoint }[] {
  const direction = (i: number) => { const a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as const; };
  return line.map(([x, z], i) => {
    const before = direction(Math.max(0, i - 1)), after = direction(Math.min(line.length - 2, i));
    const nx = -(before[1] + after[1]), nz = before[0] + after[0], mitre = 2 * half / (nx * nx + nz * nz);
    return { left: [x + nx * mitre, z + nz * mitre], right: [x - nx * mitre, z - nz * mitre] };
  });
}
function ribbon(into: Triangles, line: readonly DeckPoint[], half: number, color: Rgb): void {
  const edges = deckEdges(line, half);
  for (let i = 1; i < line.length; i++) {
    const a = edges[i - 1], b = edges[i], ay = line[i - 1][2], by = line[i][2];
    quad(into, [a.left[0], ay, a.left[1]], [b.left[0], by, b.left[1]], [b.right[0], by, b.right[1]], [a.right[0], ay, a.right[1]], [0, 1, 0], color);
  }
}
/** Sides and ends of a deck, down to a fixed depth or a constant thickness. */
function skirts(into: Triangles, line: readonly DeckPoint[], half: number, bottom: (y: number) => number, color: Rgb): void {
  const edges = deckEdges(line, half), last = line.length - 1;
  for (let i = 1; i <= last; i++) {
    const a = edges[i - 1], b = edges[i], ay = line[i - 1][2], by = line[i][2];
    for (const [p, q, o] of [[a.left, b.left, a.right], [a.right, b.right, a.left]] as const)
      quad(into, [p[0], ay, p[1]], [q[0], by, q[1]], [q[0], bottom(by), q[1]], [p[0], bottom(ay), p[1]], [p[0] - o[0], 0, p[1] - o[1]], color);
    if (bottom(ay) > FOUNDATION_Y) quad(into, [a.left[0], bottom(ay), a.left[1]], [b.left[0], bottom(by), b.left[1]], [b.right[0], bottom(by), b.right[1]], [a.right[0], bottom(ay), a.right[1]], [0, -1, 0], color);
  }
  for (const [end, inner] of [[0, 1], [last, last - 1]] as const) {
    const { left, right } = edges[end], y = line[end][2];
    quad(into, [left[0], y, left[1]], [right[0], y, right[1]], [right[0], bottom(y), right[1]], [left[0], bottom(y), left[1]], [line[end][0] - line[inner][0], 0, line[end][1] - line[inner][1]], color);
  }
}
const RISER = .17;
export const shade = ([r, g, b]: Rgb, by: number): Rgb => [r * by, g * by, b * by];
/** Visible treads straddle the smooth collision slope by half a riser. */
function treads(into: Triangles, line: readonly DeckPoint[], half: number): void {
  const edges = deckEdges(line, half);
  for (let i = 1; i < line.length; i++) {
    const a = edges[i - 1], b = edges[i], ay = line[i - 1][2], by = line[i][2], count = Math.max(1, Math.round(Math.abs(by - ay) / RISER)), rise = (by - ay) / count;
    const at = (side: 'left' | 'right', t: number, y: number): P3 => [a[side][0] + (b[side][0] - a[side][0]) * t, y, a[side][1] + (b[side][1] - a[side][1]) * t];
    for (let step = 0; step < count; step++) {
      const t0 = step / count, t1 = (step + 1) / count, y = ay + rise * (step + .5);
      quad(into, at('left', t0, y), at('left', t1, y), at('right', t1, y), at('right', t0, y), [0, 1, 0], shade(COLORS.steps, step % 2 ? .9 : 1));
      if (step < count - 1) quad(into, at('left', t1, y), at('right', t1, y), at('right', t1, y + rise), at('left', t1, y + rise), [(line[i - 1][0] - line[i][0]) * Math.sign(rise), 0, (line[i - 1][1] - line[i][1]) * Math.sign(rise)], COLORS.wall);
    }
  }
}

const PARAPET_HEIGHT = 1, PARAPET_HALF = .2, PARAPET_PIECE = 1.5;
const RAIL_HALF = .05;
/** A see-through railing: a thin top bar on posts. */
function railing(into: Triangles, [from, to]: readonly DeckPoint[]): void {
  ribbon(into, [from, to], RAIL_HALF, COLORS.parapet); skirts(into, [from, to], RAIL_HALF, y => y - .1, COLORS.parapet);
  const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / PARAPET_PIECE));
  for (let i = 0; i <= count; i++) {
    const at = (k: 0 | 1 | 2) => from[k] + (to[k] - from[k]) * i / count;
    prism(into, circle(at(0), at(1), .07, 4), at(2) - PARAPET_HEIGHT, at(2), COLORS.parapet, COLORS.parapet);
  }
}
type Crossing = (x: number, z: number, y: number) => boolean;
/** A low wall along a line, left open wherever another walkable surface continues across it. With `rail`, that is what is drawn. */
function parapet(into: Triangles, from: DeckPoint, to: DeckPoint, open: Crossing, rail?: Triangles): void {
  const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / PARAPET_PIECE));
  const at = (t: number): DeckPoint => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  const closed = Array.from({ length: count }, (_, i) => ![0, .5, 1].some(part => open(...at((i + part) / count))));
  for (let start = 0; start < count; start++) {
    if (!closed[start]) continue;
    let end = start;
    while (closed[end]) end++;
    const line = [at(start / count), at(end / count)].map(([x, z, y]): DeckPoint => [x, z, y + PARAPET_HEIGHT]);
    if (rail) railing(rail, line);
    ribbon(into, line, PARAPET_HALF, COLORS.parapet); skirts(into, line, PARAPET_HALF, y => y - PARAPET_HEIGHT - .3, COLORS.parapet);
    start = end;
  }
}
/** Crossings for the parapet of surface `self`: level decks, and terraces that rise past it. */
const crossed = (self: string): Crossing => (x, z, y) =>
  CITY_DECKS.some(d => { const deck = d.id === self ? null : deckHeight(d, x, z, .4); return deck !== null && Math.abs(deck - y) < 1.2; })
  || CITY_TERRACES.some(t => t.id !== self && t.y >= y - 1.2 && insideOutline(x, z, t.outline));

const ARCH = { depth: 1.6, span: 15, pier: 3.4, segments: 10 } as const;
/** Round arches carried on piers down to the valley floor. */
function arches(into: Triangles, deck: CityDeck): void {
  for (let i = 1; i < deck.line.length; i++) {
    const [ax, az, ay] = deck.line[i - 1], [bx, bz, by] = deck.line[i], length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length;
    const spans = Math.max(1, Math.round(length / ARCH.span)), width = length / spans, radius = (width - ARCH.pier) / 2, half = deck.half - .3;
    const under = (s: number) => ay + (by - ay) * s / length - ARCH.depth;
    const side = (s: number, sign: number, h: number): P3 => [ax + dx * s - dz * half * sign, h, az + dz * s + dx * half * sign];
    for (let n = 0; n <= spans; n++) {
      const x = ax + dx * width * n, z = az + dz * width * n;
      const outline = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]): PlanPoint => [x + dx * u * ARCH.pier / 2 - dz * v * half, z + dz * u * ARCH.pier / 2 + dx * v * half]);
      prism(into, outline, cityTerrainHeight(x, z) - 4, under(width * n) + .2, COLORS.white, COLORS.white);
      if (n === spans) continue;
      const curve = (k: number) => { const u = Math.PI * (1 - k / ARCH.segments); const s = width * (n + .5) + Math.cos(u) * radius; return { s, h: under(s) - radius + Math.sin(u) * (radius - .4) }; };
      for (let k = 0; k < ARCH.segments; k++) {
        const p = curve(k), q = curve(k + 1);
        for (const sign of [-1, 1]) quad(into, side(p.s, sign, p.h), side(q.s, sign, q.h), side(q.s, sign, under(q.s)), side(p.s, sign, under(p.s)), [-dz * sign, 0, dx * sign], COLORS.white);
        quad(into, side(p.s, -1, p.h), side(q.s, -1, q.h), side(q.s, 1, q.h), side(p.s, 1, p.h), [0, -1, 0], COLORS.wall);
      }
    }
  }
}

const TERRAIN_CELL = 2.5;
function terrain(minX: number, maxX: number, minZ: number, maxZ: number): Triangles {
  const into = triangles(), columns = Math.ceil((maxX - minX) / TERRAIN_CELL), rows = Math.ceil((maxZ - minZ) / TERRAIN_CELL);
  const points = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c): P3 => {
    const x = minX + (maxX - minX) * c / columns, z = minZ + (maxZ - minZ) * r / rows; return [x, cityTerrainHeight(x, z), z];
  }));
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const corners = [points[r][c], points[r][c + 1], points[r + 1][c + 1], points[r + 1][c]] as const, heights = corners.map(p => p[1]);
    const color = Math.max(...heights) - Math.min(...heights) > 2.2 ? COLORS.steep : Math.max(...heights) < -.8 ? COLORS.sand : COLORS.grass;
    quad(into, ...corners, [0, 1, 0], color);
  }
  return into;
}
function gate(into: Triangles, arch: Triangles): void {
  const lintel: readonly PlanPoint[] = [[-5.5, -44.5], [5.5, -44.5], [5.5, -41.5], [-5.5, -41.5]];
  prism(arch, lintel, 7, 10, COLORS.white, COLORS.white);
  quad(arch, [-5.5, 7, -44.5], [5.5, 7, -44.5], [5.5, 7, -41.5], [-5.5, 7, -41.5], [0, -1, 0], COLORS.white);
  for (const [from, to] of [[-62, -8], [8, 50]]) prism(into, [[from, -44], [to, -44], [to, -42], [from, -42]], -1, 6, COLORS.white, COLORS.white);
}
function joined(...parts: readonly Triangles[]): Triangles {
  return { positions: parts.flatMap(p => p.positions), normals: parts.flatMap(p => p.normals), colors: parts.flatMap(p => p.colors) };
}

export interface CityGeometry { readonly solid: Triangles; readonly collision: Triangles; readonly terrain: Triangles; readonly paint: Triangles; readonly markers: Triangles }
/** `solid` is drawn, `collision` has smooth slopes under its stairs; terrain serves both purposes.
 * `dressed` leaves the plain building masses out of `solid`: cityBuildings and cityDressing draw real ones there.
 * Only the preview needs its own stand-in field: the region has the real meadow. */
export function buildCityGeometry(withField = true, dressed = false): CityGeometry {
  const shared = triangles(), steps = triangles(), slopes = triangles(), paint = triangles(), markers = triangles(), masses = dressed ? slopes : shared;
  for (const cliff of CITY_CLIFFS) {
    walls(shared, cliff.top, cliff.topY, cliff.foot, cliff.footY, COLORS.rock);
    walls(shared, cliff.foot, cliff.footY, cliff.foot, FOUNDATION_Y, COLORS.rock);
  }
  for (const terrace of CITY_TERRACES) {
    prism(shared, terrace.outline, FOUNDATION_Y, terrace.y, PAVING[terrace.y], COLORS.wall);
    if (terrace.parapet) terrace.outline.forEach(([x, z], i) => {
      const [nx, nz] = terrace.outline[(i + 1) % terrace.outline.length];
      const rail = terrace.parapet === 'rail';
      parapet(rail ? slopes : shared, [x, z, terrace.y], [nx, nz, terrace.y], crossed(terrace.id), rail ? steps : undefined);
    });
  }
  for (const deck of CITY_DECKS) {
    const pier = deck.id.startsWith('pier');
    if (deck.steps) { treads(steps, deck.line, deck.half); ribbon(slopes, deck.line, deck.half, COLORS.steps); }
    else ribbon(shared, deck.line, deck.half, pier ? COLORS.wood : COLORS.street);
    skirts(shared, deck.line, deck.half, deck.kind === 'solid' ? () => FOUNDATION_Y : y => y - (pier ? .6 : ARCH.depth), pier ? COLORS.wood : COLORS.wall);
    if (deck.id === 'aqueduct') arches(shared, deck);
    if (deck.parapet) {
      const edges = deckEdges(deck.line, deck.half - PARAPET_HALF);
      for (const side of ['left', 'right'] as const) for (let i = 1; i < edges.length; i++)
        parapet(shared, [...edges[i - 1][side], deck.line[i - 1][2]], [...edges[i][side], deck.line[i][2]], crossed(deck.id));
    }
  }
  for (const lot of CITY_LOTS) { const color = lot.y === 36 ? COLORS.palace : COLORS.lot; prism(masses, lot.outline, FOUNDATION_Y, lot.y + lot.height, color, color); }
  for (const t of CITY_TOWERS) {
    const square: readonly PlanPoint[] = [[t.x - t.half, t.z - t.half], [t.x + t.half, t.z - t.half], [t.x + t.half, t.z + t.half], [t.x - t.half, t.z + t.half]];
    prism(masses, square, t.base - 1, t.shaft, COLORS.white, COLORS.white);
    walls(masses, square, t.shaft, square.map(() => [t.x, t.z] as const), t.top, COLORS.spire);
  }
  gate(shared, masses);
  for (const square of CITY_SQUARES) cap(paint, square.outline, square.y + .02, COLORS.street);
  for (const street of CITY_STREETS) ribbon(paint, street.line.map(([x, z]) => [x, z, street.y + .02] as const), street.half, COLORS.street);
  for (const m of CITY_MARKERS) prism(markers, circle(m.x, m.z, .35, 8), m.y, m.y + 3.2, COLORS[m.kind], COLORS[m.kind]);
  const city = terrain(-112.5, CITY_BOUNDS.maxX + 10, FIELD_EDGE_Z, CITY_BOUNDS.maxZ + 10);
  const field = withField ? [terrain(MEADOW_BOUNDS.minX, CITY_BOUNDS.maxX + 10, -200, FIELD_EDGE_Z)] : [];
  return { solid: joined(shared, steps), collision: joined(shared, slopes), terrain: joined(city, ...field), paint, markers };
}
