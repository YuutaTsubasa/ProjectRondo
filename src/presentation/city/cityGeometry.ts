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
/** `from` and `to` pick points of the line, so a part keeps the whole line's mitres. */
function ribbon(into: Triangles, line: readonly DeckPoint[], half: number, color: Rgb, lift = 0, from = 0, to = line.length - 1): void {
  const edges = deckEdges(line, half);
  for (let i = from + 1; i <= to; i++) {
    const a = edges[i - 1], b = edges[i], ay = line[i - 1][2] + lift, by = line[i][2] + lift;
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
function treads(into: Triangles, line: readonly DeckPoint[], half: number, from: number, to: number): void {
  const edges = deckEdges(line, half);
  for (let i = from + 1; i <= to; i++) {
    const a = edges[i - 1], b = edges[i], ay = line[i - 1][2], by = line[i][2], count = Math.max(1, Math.round(Math.abs(by - ay) / RISER)), rise = (by - ay) / count;
    const at = (side: 'left' | 'right', t: number, y: number): P3 => [a[side][0] + (b[side][0] - a[side][0]) * t, y, a[side][1] + (b[side][1] - a[side][1]) * t];
    for (let step = 0; step < count; step++) {
      const t0 = step / count, t1 = (step + 1) / count, y = ay + rise * (step + .5);
      quad(into, at('left', t0, y), at('left', t1, y), at('right', t1, y), at('right', t0, y), [0, 1, 0], shade(COLORS.steps, step % 2 ? .9 : 1));
      if (step < count - 1) quad(into, at('left', t1, y), at('right', t1, y), at('right', t1, y + rise), at('left', t1, y + rise), [(line[i - 1][0] - line[i][0]) * Math.sign(rise), 0, (line[i - 1][1] - line[i][1]) * Math.sign(rise)], COLORS.wall);
    }
  }
}

export const PLANKS = [1, .88, .95, .82].map(by => shade(COLORS.wood, by));
/** The pier's darker timbers: what shows between the boards, the sides and board edges, and the kerb. */
export const PIER = { dark: shade(COLORS.wood, .45), side: shade(COLORS.wood, .62), kerb: shade(COLORS.wood, .72) } as const;
const BOARD = { width: .3, gap: .03, thick: .045 } as const, KERB = { width: .14, tall: .1 } as const;
/**
 * A pier's deck: separate boards laid across it, with dark gaps between them and a little thickness, their ends
 * ragged past the edge; and a timber kerb along each side beyond the first stretch from the quay.
 */
function boards(into: Triangles, line: readonly DeckPoint[], half: number): void {
  const edges = deckEdges(line, half);
  // What shows through the gaps.
  ribbon(into, line, half, PIER.dark);
  for (let i = 1, n = 0; i < line.length; i++) {
    const a = edges[i - 1], b = edges[i], length = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]), count = Math.max(1, Math.round(length / BOARD.width)), gap = BOARD.gap / length / 2;
    const across = [a.left[0] - a.right[0], a.left[1] - a.right[1]], span = Math.hypot(across[0], across[1]), out = [across[0] / span, across[1] / span];
    const along: P3 = [line[i][0] - line[i - 1][0], 0, line[i][1] - line[i - 1][1]], back: P3 = [-along[0], 0, -along[2]];
    for (let k = 0; k < count; k++, n++) {
      // Each board's ends reach a little past the edge, by a different amount.
      const reach = (side: number) => .02 + ((n * 37 + side * 11) % 7) / 7 * .07;
      const t0 = k / count + gap, t1 = (k + 1) / count - gap, color = PLANKS[n * 7 % 11 % 4];
      const at = (side: 'left' | 'right', t: number, up: number): P3 => {
        const s = side === 'left' ? 1 : -1, r = reach(s);
        return [a[side][0] + (b[side][0] - a[side][0]) * t + out[0] * s * r, line[i - 1][2] + (line[i][2] - line[i - 1][2]) * t + up, a[side][1] + (b[side][1] - a[side][1]) * t + out[1] * s * r];
      };
      const top = [at('left', t0, BOARD.thick), at('left', t1, BOARD.thick), at('right', t1, BOARD.thick), at('right', t0, BOARD.thick)] as const;
      const low = [at('left', t0, 0), at('left', t1, 0), at('right', t1, 0), at('right', t0, 0)] as const;
      quad(into, top[0], top[1], top[2], top[3], [0, 1, 0], color);
      quad(into, top[1], top[2], low[2], low[1], along, PIER.side); quad(into, top[0], top[3], low[3], low[0], back, PIER.side);
      quad(into, top[0], top[1], low[1], low[0], [out[0], 0, out[1]], PIER.side); quad(into, top[3], top[2], low[2], low[3], [-out[0], 0, -out[1]], PIER.side);
    }
    if (i === 1) continue;
    // The kerb: a squared timber on the boards along each side.
    for (const side of [1, -1]) {
      const inner = deckEdges([line[i - 1], line[i]], half - KERB.width), outer = deckEdges([line[i - 1], line[i]], half), key = side > 0 ? 'left' : 'right';
      const y0 = line[i - 1][2] + BOARD.thick, y1 = line[i][2] + BOARD.thick, kerb = PIER.kerb;
      const p = outer[0][key], q = outer[1][key], r = inner[1][key], o = inner[0][key];
      quad(into, [p[0], y0 + KERB.tall, p[1]], [q[0], y1 + KERB.tall, q[1]], [r[0], y1 + KERB.tall, r[1]], [o[0], y0 + KERB.tall, o[1]], [0, 1, 0], kerb);
      quad(into, [o[0], y0 + KERB.tall, o[1]], [r[0], y1 + KERB.tall, r[1]], [r[0], y1, r[1]], [o[0], y0, o[1]], [-out[0] * side, 0, -out[1] * side], PIER.side);
      quad(into, [p[0], y0 + KERB.tall, p[1]], [q[0], y1 + KERB.tall, q[1]], [q[0], y1 - BOARD.thick, q[1]], [p[0], y0 - BOARD.thick, p[1]], [out[0] * side, 0, out[1] * side], PIER.side);
    }
  }
}

const PARAPET_HEIGHT = 1, PARAPET_HALF = .2, PARAPET_PIECE = .25;
const RAIL_HALF = .05, RAIL_POSTS = 1.5;
/** A see-through railing: a thin top bar on posts. */
function railing(into: Triangles, [from, to]: readonly DeckPoint[]): void {
  ribbon(into, [from, to], RAIL_HALF, COLORS.parapet); skirts(into, [from, to], RAIL_HALF, y => y - .1, COLORS.parapet);
  const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / RAIL_POSTS));
  for (let i = 0; i <= count; i++) {
    const at = (k: 0 | 1 | 2) => from[k] + (to[k] - from[k]) * i / count;
    prism(into, circle(at(0), at(1), .07, 4), at(2) - PARAPET_HEIGHT, at(2), COLORS.parapet, COLORS.parapet);
  }
}
type Crossing = (x: number, z: number, y: number) => boolean;
/** How far two walls must run past the corner at `b` for their outer edges to meet. */
function cornerReach(a: PlanPoint | DeckPoint | undefined, b: PlanPoint | DeckPoint, c: PlanPoint | DeckPoint | undefined): number {
  if (!a || !c) return 0;
  const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  return Math.min(PARAPET_HALF * 2, PARAPET_HALF * Math.abs(Math.tan(turn / 2)));
}
/** A low wall along a line, left open wherever another walkable surface continues across it. `reach` runs it past the ends of the line. With `rail`, that is what is drawn. */
function parapet(into: Triangles, from: DeckPoint, to: DeckPoint, open: Crossing, reach: readonly [number, number], rail?: Triangles): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), count = Math.max(1, Math.round(length / PARAPET_PIECE));
  const at = (t: number): DeckPoint => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  const closed = Array.from({ length: count }, (_, i) => ![0, .5, 1].some(part => open(...at((i + part) / count))));
  for (let start = 0; start < count; start++) {
    if (!closed[start]) continue;
    let end = start;
    while (closed[end]) end++;
    // A stub between two openings is no wall.
    if (start > 0 && end < count && end - start < 4) { start = end; continue; }
    const line = [at(start ? start / count : -reach[0] / length), at(end < count ? end / count : 1 + reach[1] / length)].map(([x, z, y]): DeckPoint => [x, z, y + PARAPET_HEIGHT]);
    if (rail) railing(rail, line);
    ribbon(into, line, PARAPET_HALF, COLORS.parapet); skirts(into, line, PARAPET_HALF, y => y - PARAPET_HEIGHT - .3, COLORS.parapet);
    start = end;
  }
}
/** Crossings for the parapet of surface `self`: level decks, and terraces that rise past it. It runs on into the parapet of a deck that has one. */
const crossed = (self: string): Crossing => (x, z, y) =>
  CITY_DECKS.some(d => { const deck = d.id === self ? null : deckHeight(d, x, z, d.parapet ? -PARAPET_HALF : .05); return deck !== null && Math.abs(deck - y) < 1.2; })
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

const BUTTRESS = { every: 9, half: .6, depth: .55, drop: 5 } as const;
/** Buttresses along the top edge `from`-`to` of a high retaining wall, wherever nothing is built against its foot. `out` points away from the wall. */
function buttresses(into: Triangles, from: DeckPoint, to: DeckPoint, out: PlanPoint): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / length, dz = (to[1] - from[1]) / length, count = Math.floor((length - 2) / BUTTRESS.every);
  for (let i = 0; i <= count; i++) {
    const s = length / 2 + (i - count / 2) * BUTTRESS.every, t = s / length, top = from[2] + (to[2] - from[2]) * t - 1.1;
    if (length < 4) return;
    const at = (u: number, v: number): PlanPoint => [from[0] + dx * (s + u) + out[0] * v, from[1] + dz * (s + u) + out[1] * v], outline = [at(-BUTTRESS.half, -.3), at(BUTTRESS.half, -.3), at(BUTTRESS.half, BUTTRESS.depth), at(-BUTTRESS.half, BUTTRESS.depth)];
    const open = ([-1.4, 0, 1.4] as const).flatMap(u => [at(u, .5), at(u, 1.6)]).every(([x, z]) => {
      const built = [...CITY_TERRACES.map(terrace => insideOutline(x, z, terrace.outline) ? terrace.y : -99), ...CITY_DECKS.map(deck => deckHeight(deck, x, z, .3) ?? -99), cityTerrainHeight(x, z)];
      return Math.max(...built) < top + 1.1 - BUTTRESS.drop && !CITY_LOTS.some(lot => insideOutline(x, z, lot.outline)) && CITY_MARKERS.every(m => Math.hypot(m.x - x, m.z - z) > 2.5);
    });
    if (!open) continue;
    walls(into, outline, top, outline, FOUNDATION_Y, COLORS.white);
    // The cap slopes back up to the wall.
    const [a, b, c, d] = outline.map(([x, z], k): P3 => [x, top + (k < 2 ? .6 : 0), z]);
    quad(into, a, b, c, d, [out[0] * .1, 1, out[1] * .1], COLORS.parapet);
    for (const [high, low, side] of [[b, c, 1], [a, d, -1]] as const) face(into, high, low, [high[0], top, high[2]], [dx * side, 0, dz * side], COLORS.white);
  }
}

/** Streets lie this far above their terrace. */
const PAINT_LIFT = .02;
const TERRAIN_CELL = 2.5;
/** `tuck` lowers what lies beyond the city's bounds. */
function terrain(minX: number, maxX: number, minZ: number, maxZ: number, tuck = 0): Triangles {
  const into = triangles(), columns = Math.ceil((maxX - minX) / TERRAIN_CELL), rows = Math.ceil((maxZ - minZ) / TERRAIN_CELL);
  const points = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c): P3 => {
    const x = minX + (maxX - minX) * c / columns, z = minZ + (maxZ - minZ) * r / rows; return [x, cityTerrainHeight(x, z) - (x > CITY_BOUNDS.maxX || z > CITY_BOUNDS.maxZ ? tuck : 0), z];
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
  // Stone inside the gate model's piers, which are not closed all round.
  for (const x of [-6.05, 6.05]) prism(into, [[x - 1.45, -45.3], [x + 1.45, -45.3], [x + 1.45, -40.7], [x - 1.45, -40.7]], -1, 9, COLORS.wall, COLORS.wall);
  quad(arch, [-5.5, 7, -44.5], [5.5, 7, -44.5], [5.5, 7, -41.5], [-5.5, 7, -41.5], [0, -1, 0], COLORS.white);
  for (const [from, to] of [[-62, -8], [8, 50]]) prism(into, [[from, -44], [to, -44], [to, -42], [from, -42]], -1, 6, COLORS.white, COLORS.white);
  ramparts(into);
}

const RAMPART = { half: 1.2, top: 9, merlon: 2.6 } as const;
/** The meadow comes up level with the lower town, so the gate's wall runs on: into the sea, and round the quay and the lower town to the upper town's cliff. */
function ramparts(into: Triangles): void {
  prism(into, [[-72, -44], [-62, -44], [-62, -42], [-72, -42]], FOUNDATION_Y, 6, COLORS.white, COLORS.white);
  // Its inner face stands on the quay's and the lower town's edges; past the last corner it runs on into the rock.
  const edge: readonly PlanPoint[] = [[50, -44], [50, -5], [62, 44], [40, 84], [24, 118], [21.6, 123.4]];
  const line = deckEdges(edge, RAMPART.half).map(e => e.right), faces = deckEdges(line, RAMPART.half);
  for (let i = 1; i < line.length; i++) {
    const a = faces[i - 1], b = faces[i];
    prism(into, [a.left, b.left, b.right, a.right], FOUNDATION_Y, RAMPART.top, COLORS.white, COLORS.white);
    merlons(into, a.right, b.right, a.left, RAMPART.top);
  }
  for (const [from, to] of [[-72, -8], [8, 51]]) merlons(into, [from, -44], [to, -44], [from, -42], 6);
  // Towers where the wall turns and where it stands in the sea.
  for (const [[x, z], radius, top] of [[[-72, -43], 3.6, 8.5], [line[0], 3.8, 11.5], [line[1], 3.4, 11.5], [line[3], 3.4, 11.5]] as const) {
    prism(into, circle(x, z, radius, 20), FOUNDATION_Y, top, COLORS.white, COLORS.white);
    // The cornice stops short of the top, so its cap never shares the tower's plane.
    prism(into, circle(x, z, radius + .35, 20), top - .6, top - .05, COLORS.parapet, COLORS.parapet);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2, b = a + Math.PI * 2 / 20;
      prism(into, [[x + Math.cos(a) * radius, z + Math.sin(a) * radius], [x + Math.cos(b) * radius, z + Math.sin(b) * radius], [x + Math.cos(b) * (radius - .5), z + Math.sin(b) * (radius - .5)], [x + Math.cos(a) * (radius - .5), z + Math.sin(a) * (radius - .5)]], top, top + .9, COLORS.white, COLORS.white);
    }
  }
}
/** Battlements along the outer face `from`-`to` of a wall top; `inner` is any point on the wall's inner side. */
function merlons(into: Triangles, from: PlanPoint, to: PlanPoint, inner: PlanPoint, top: number): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / length, dz = (to[1] - from[1]) / length;
  const side = Math.sign((inner[0] - from[0]) * -dz + (inner[1] - from[1]) * dx), count = Math.floor(length / RAMPART.merlon);
  for (let i = 0; i < count; i++) {
    const s = (length - count * RAMPART.merlon) / 2 + (i + .25) * RAMPART.merlon, e = s + RAMPART.merlon / 2;
    const at = (u: number, v: number): PlanPoint => [from[0] + dx * u - dz * v * side, from[1] + dz * u + dx * v * side];
    prism(into, [at(s, 0), at(e, 0), at(e, .5), at(s, .5)], top, top + .9, COLORS.white, COLORS.white);
  }
}
function joined(...parts: readonly Triangles[]): Triangles {
  return { positions: parts.flatMap(p => p.positions), normals: parts.flatMap(p => p.normals), colors: parts.flatMap(p => p.colors) };
}

export interface CityGeometry { readonly solid: Triangles; readonly collision: Triangles; readonly terrain: Triangles; readonly paint: Triangles; readonly markers: Triangles }
/** `solid` is drawn, `collision` has smooth slopes under its stairs; terrain serves both purposes.
 * `dressed` leaves the plain building masses and cliffs out of `solid`: cityBuildings, cityDressing and cityCliffs draw real ones there.
 * Only the preview needs its own stand-in field: the region has the real meadow. */
export function buildCityGeometry(withField = true, dressed = false): CityGeometry {
  const shared = triangles(), steps = triangles(), slopes = triangles(), paint = triangles(), markers = triangles(), masses = dressed ? slopes : shared;
  for (const cliff of CITY_CLIFFS) {
    walls(masses, cliff.top, cliff.topY, cliff.foot, cliff.footY, COLORS.rock);
    walls(masses, cliff.foot, cliff.footY, cliff.foot, FOUNDATION_Y, COLORS.rock);
  }
  for (const terrace of CITY_TERRACES) {
    prism(shared, terrace.outline, FOUNDATION_Y, terrace.y, PAVING[terrace.y], COLORS.wall);
    const turn = Math.sign(signedArea(terrace.outline));
    // The cliffs carry the two highest terraces.
    if (!CITY_CLIFFS.some(cliff => cliff.top === terrace.outline)) terrace.outline.forEach(([x, z], i) => { const [nx, nz] = terrace.outline[(i + 1) % terrace.outline.length], l = Math.hypot(nx - x, nz - z); buttresses(shared, [x, z, terrace.y], [nx, nz, terrace.y], [(nz - z) / l * turn, (x - nx) / l * turn]); });
    if (terrace.parapet) terrace.outline.forEach(([x, z], i) => {
      const o = terrace.outline, at = (k: number) => o[(i + k + o.length) % o.length], [nx, nz] = at(1);
      const rail = terrace.parapet === 'rail';
      parapet(rail ? slopes : shared, [x, z, terrace.y], [nx, nz, terrace.y], crossed(terrace.id), [cornerReach(at(-1), at(0), at(1)), cornerReach(at(0), at(1), at(2))], rail ? steps : undefined);
    });
  }
  for (const deck of CITY_DECKS) {
    const pier = deck.id.startsWith('pier');
    // A deck's level ends lie on the terraces they meet. Drawn in that plane they would flicker, so the whole deck is drawn a little higher and its ends are laid on top like a street.
    const last = deck.line.length - 1;
    let head = 0, tail = last;
    while (head < last && deck.line[head + 1][2] === deck.line[0][2]) head++;
    while (tail > head && deck.line[tail - 1][2] === deck.line[last][2]) tail--;
    const color = pier ? COLORS.wood : COLORS.street, side = pier ? PIER.side : COLORS.wall, lift = pier ? .04 : PAINT_LIFT;
    const drawn = deck.line.map(([x, z, y]): DeckPoint => [x, z, y + lift]), bottom = deck.kind === 'solid' ? () => FOUNDATION_Y : (y: number) => y - (pier ? .6 : ARCH.depth);
    ribbon(slopes, deck.line, deck.half, color);
    if (pier) boards(steps, drawn, deck.half);
    else if (deck.steps) treads(steps, drawn, deck.half, head, tail); else ribbon(steps, drawn, deck.half, color, 0, head, tail);
    if (!pier) for (const [from, to] of [[0, head], [tail, last]]) ribbon(paint, drawn, deck.half, color, 0, from, to);
    skirts(slopes, deck.line, deck.half, bottom, side); skirts(steps, drawn, deck.half, bottom, side);
    if (deck.id === 'aqueduct') arches(shared, deck);
    if (deck.kind === 'solid') {
      const edges = deckEdges(deck.line, deck.half);
      for (const [near, far] of [['left', 'right'], ['right', 'left']] as const) for (let i = 1; i < edges.length; i++) { const a = edges[i - 1][near], o = edges[i - 1][far], l = Math.hypot(a[0] - o[0], a[1] - o[1]), b = edges[i][near], k = Math.hypot(b[0] - a[0], b[1] - a[1]), side = Math.sign((b[1] - a[1]) * (a[0] - o[0]) - (b[0] - a[0]) * (a[1] - o[1])); if (l && k) buttresses(shared, [...a, deck.line[i - 1][2]], [...b, deck.line[i][2]], [(b[1] - a[1]) / k * side, (a[0] - b[0]) / k * side]); }
    }
    if (deck.parapet) {
      const edges = deckEdges(deck.line, deck.half - PARAPET_HALF);
      for (const side of ['left', 'right'] as const) for (let i = 1; i < edges.length; i++)
        parapet(shared, [...edges[i - 1][side], deck.line[i - 1][2]], [...edges[i][side], deck.line[i][2]], crossed(deck.id), [cornerReach(edges[i - 2]?.[side], edges[i - 1][side], edges[i][side]), cornerReach(edges[i - 1][side], edges[i][side], edges[i + 1]?.[side])]);
    }
  }
  for (const lot of CITY_LOTS) { const color = lot.y === 36 ? COLORS.palace : COLORS.lot; prism(masses, lot.outline, FOUNDATION_Y, lot.y + lot.height, color, color); }
  for (const t of CITY_TOWERS) {
    const square: readonly PlanPoint[] = [[t.x - t.half, t.z - t.half], [t.x + t.half, t.z - t.half], [t.x + t.half, t.z + t.half], [t.x - t.half, t.z + t.half]];
    prism(masses, square, t.base - 1, t.shaft, COLORS.white, COLORS.white);
    walls(masses, square, t.shaft, square.map(() => [t.x, t.z] as const), t.top, COLORS.spire);
  }
  gate(shared, masses);
  for (const square of CITY_SQUARES) cap(paint, square.outline, square.y + PAINT_LIFT, COLORS.street);
  for (const street of CITY_STREETS) ribbon(paint, street.line.map(([x, z]) => [x, z, street.y] as const), street.half, COLORS.street, PAINT_LIFT);
  for (const m of CITY_MARKERS) prism(markers, circle(m.x, m.z, .35, 8), m.y, m.y + 3.2, COLORS[m.kind], COLORS[m.kind]);
  // In the region the continent's ground carries on from the city's: one cell of the city's tucks in just under it.
  const past = withField ? 10 : 0;
  const city = terrain(-112.5, CITY_BOUNDS.maxX + (past || 2.5), FIELD_EDGE_Z, CITY_BOUNDS.maxZ + (past || 2), past ? 0 : .15);
  const field = withField ? [terrain(MEADOW_BOUNDS.minX, CITY_BOUNDS.maxX + 10, -200, FIELD_EDGE_Z)] : [];
  return { solid: joined(shared, steps), collision: joined(shared, slopes), terrain: joined(city, ...field), paint, markers };
}
