import { CITY_LOTS, CITY_TOWERS, circle, type PlanPoint } from '../../domain/city/cityPlan';
import { rng } from '../../domain/math/rng';
import { cap, prism, quad, signedArea, triangles, walls, type P3, type Rgb, type Triangles } from './cityGeometry';

/** Triangles by the stonework they are drawn with; vertex colours are linear tints. */
export interface CityFinish { readonly wall: Triangles; readonly paving: Triangles; readonly slate: Triangles; readonly plain: Triangles }
export const createFinish = (): CityFinish => ({ wall: triangles(), paving: triangles(), slate: triangles(), plain: triangles() });
export const linear = (hex: string): Rgb => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as Rgb;

const WALLS = ['#ddd3c2', '#d6cab4', '#e2dacb', '#cfc4b1'].map(linear), TRIM = linear('#e8e0d1'), GLASS = linear('#2c4f74'), GOLD = linear('#b8985a');
const ROOFS = ['#4f7fb4', '#456fa3', '#5c8cbd', '#3c6496'].map(linear);
/** The lots whose streets are fronted with modelled houses (cityDressing); only a low inner block is generated there. */
export const MODELLED_LOTS: readonly number[] = [0, 1, 2, 3];

const centre = (outline: readonly PlanPoint[]): PlanPoint => [outline.reduce((s, p) => s + p[0], 0) / outline.length, outline.reduce((s, p) => s + p[1], 0) / outline.length];
/** Moves every edge of a convex outline outward by `by` metres (inward when negative). */
export function offsetOutline(outline: readonly PlanPoint[], by: number): PlanPoint[] {
  const turn = Math.sign(signedArea(outline)), count = outline.length;
  const normal = (i: number) => { const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % count], l = Math.hypot(bx - ax, bz - az); return [(bz - az) / l * turn, (ax - bx) / l * turn] as const; };
  return outline.map(([x, z], i) => { const a = normal((i + count - 1) % count), b = normal(i), k = by / Math.max(.3, 1 + a[0] * b[0] + a[1] * b[1]); return [x + (a[0] + b[0]) * k, z + (a[1] + b[1]) * k] as const; });
}

/** An arched window (or a door, from the ground) standing just proud of a wall. `n` is the wall's outward normal. */
function opening(into: CityFinish, x: number, y: number, z: number, n: PlanPoint, width: number, height: number, glass: Rgb = GLASS): void {
  const at = (u: number, v: number, out: number): P3 => [x - n[1] * u + n[0] * out, y + v, z + n[0] * u + n[1] * out], facing: P3 = [n[0], 0, n[1]];
  const outline = (w: number, h: number) => { const r = w / 2; return [[-r, 0], [r, 0], ...Array.from({ length: 7 }, (_, i) => [Math.cos(i / 6 * Math.PI) * r, h - r + Math.sin(i / 6 * Math.PI) * r])] as const; };
  const fill = (shape: ReturnType<typeof outline>, out: number, lift: number, color: Rgb) => { for (let i = 1; i < shape.length - 1; i++) { const [a, b, c] = [shape[0], shape[i], shape[i + 1]].map(p => at(p[0], p[1] + lift, out)); quad(into.plain, a, b, c, c, facing, color); } };
  const frame = outline(width + .4, height + .3);
  fill(frame, .1, -.1, TRIM); fill(outline(width, height), .12, 0, glass);
  frame.forEach((p, i) => { const q = frame[(i + 1) % frame.length]; quad(into.plain, at(p[0], p[1] - .1, 0), at(q[0], q[1] - .1, 0), at(q[0], q[1] - .1, .1), at(p[0], p[1] - .1, .1), [n[0] * .01 - n[1] * (p[0] + q[0]), p[1] + q[1] - height, n[1] * .01 + n[0] * (p[0] + q[0])], TRIM); });
  // Glazing bars and a sill.
  for (const [u, v, w, h] of [[0, height / 2, .07, height], [0, height * .42, width, .07]] as const) quad(into.plain, at(u - w / 2, v - h / 2, .13), at(u + w / 2, v - h / 2, .13), at(u + w / 2, v + h / 2, .13), at(u - w / 2, v + h / 2, .13), facing, TRIM);
  if (y > 0) box(into.plain, at(0, -.18, .12), n, width + .7, .14, .3, TRIM);
}
/** A box centred at `p`, `width` along the wall and `depth` out from it. */
function box(into: Triangles, p: P3, n: PlanPoint, width: number, height: number, depth: number, color: Rgb): void {
  const outline = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]): PlanPoint => [p[0] - n[1] * u * width / 2 + n[0] * v * depth / 2, p[2] + n[0] * u * width / 2 + n[1] * v * depth / 2]);
  prism(into, outline, p[1] - height / 2, p[1] + height / 2, color, color);
}

const STOREY = 3.3, BAY = 2.7;
/** One building on a convex plot: plinth, storeys of windows, cornice and a hipped slate roof. `blind` edges adjoin a neighbour. */
function house(into: CityFinish, outline: readonly PlanPoint[], base: number, height: number, pick: number, blind: readonly number[] = []): void {
  const wall = WALLS[pick % WALLS.length], roof = ROOFS[(pick >> 2) % ROOFS.length], top = base + height, turn = Math.sign(signedArea(outline));
  prism(into.wall, outline, base - 1, top, wall, wall);
  prism(into.plain, offsetOutline(outline, .12), base - 1, base + .7, TRIM, TRIM);
  prism(into.plain, offsetOutline(outline, .08), base + STOREY + .05, base + STOREY + .25, TRIM, TRIM);
  prism(into.plain, offsetOutline(outline, .22), top - .45, top - .15, TRIM, TRIM);
  prism(into.plain, offsetOutline(outline, .42), top - .15, top + .1, TRIM, TRIM);
  roofOver(into.slate, offsetOutline(outline, .36), top + .1, roof);
  const floors = Math.max(1, Math.floor((height - .6) / STOREY));
  outline.forEach(([ax, az], i) => {
    if (blind.includes(i)) return;
    const [bx, bz] = outline[(i + 1) % outline.length], length = Math.hypot(bx - ax, bz - az), n: PlanPoint = [(bz - az) / length * turn, (ax - bx) / length * turn], bays = Math.floor((length - .6) / BAY);
    for (let bay = 0; bay < bays; bay++) {
      const t = (bay + .5) / bays, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (let floor = 0; floor < floors; floor++) {
        const door = floor === 0 && bay === pick % bays && bays > 1;
        if (door) opening(into, x, base + .05, z, n, 1.25, 2.5, linear('#4f3a29')); else opening(into, x, base + floor * STOREY + (floor ? .95 : 1.05), z, n, 1.05, floor ? 1.85 : 1.7);
      }
    }
  });
}
/** A hipped roof on a four-sided plot, a flat-topped mansard on anything else. */
function roofOver(into: Triangles, outline: readonly PlanPoint[], y: number, color: Rgb): void {
  const span = (i: number) => Math.hypot(outline[i][0] - outline[(i + 1) % outline.length][0], outline[i][1] - outline[(i + 1) % outline.length][1]);
  if (outline.length !== 4) {
    const [cx, cz] = centre(outline), upper = outline.map(([x, z]): PlanPoint => [cx + (x - cx) * .72, cz + (z - cz) * .72]);
    walls(into, upper, y + 2.6, outline, y, color); cap(into, upper, y + 2.6, color);
    return;
  }
  // The ridge runs along the longer side, drawn in from both ends.
  const o = span(0) + span(2) >= span(1) + span(3) ? outline : [...outline.slice(1), outline[0]], mid = (a: PlanPoint, b: PlanPoint): PlanPoint => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const from = mid(o[0], o[3]), to = mid(o[1], o[2]), length = Math.hypot(to[0] - from[0], to[1] - from[1]), width = Math.hypot(o[0][0] - o[3][0], o[0][1] - o[3][1]), hip = Math.min(.46, width * .42 / length);
  const at = (t: number): PlanPoint => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], ridge = [at(hip), at(1 - hip), at(1 - hip), at(hip)];
  walls(into, ridge, y + Math.min(4.2, width * .36), o, y, color);
}

/** Splits a four-sided lot into terraced houses along its longer axis. */
function terrace(into: CityFinish, lot: (typeof CITY_LOTS)[number], random: () => number): void {
  const o = lot.outline, length = (a: PlanPoint, b: PlanPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const p = length(o[0], o[1]) + length(o[2], o[3]) >= length(o[1], o[2]) + length(o[3], o[0]) ? o : [...o.slice(1), o[0]];
  const along = (a: PlanPoint, b: PlanPoint, t: number): PlanPoint => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], count = Math.max(2, Math.round((length(p[0], p[1]) + length(p[2], p[3])) / 2 / 8.5));
  for (let i = 0; i < count; i++) {
    const a = i / count, b = (i + 1) / count, plot = [along(p[0], p[1], a), along(p[0], p[1], b), along(p[3], p[2], b), along(p[3], p[2], a)];
    house(into, plot, lot.y, lot.height * (.78 + random() * .3), Math.floor(random() * 64), [...(i < count - 1 ? [1] : []), ...(i > 0 ? [3] : [])]);
  }
}

/** The palace: tall arched windows between buttresses, with the main tower rising out of it. */
function palace(into: CityFinish, lot: (typeof CITY_LOTS)[number]): void {
  const { outline, y, height } = lot, top = y + height, turn = Math.sign(signedArea(outline));
  prism(into.wall, outline, y - 1, top, WALLS[2], WALLS[2]);
  for (const [by, from, to] of [[.3, y - 1, y + 1.2], [.15, y + 8, y + 8.4], [.35, top - .6, top]] as const) prism(into.plain, offsetOutline(outline, by), from, to, TRIM, TRIM);
  const middle = centre(outline), upper = outline.map(([x, z]): PlanPoint => [middle[0] + (x - middle[0]) * .74, middle[1] + (z - middle[1]) * .74]);
  walls(into.slate, upper, top + 7, outline, top, ROOFS[3]); cap(into.slate, upper, top + 7, ROOFS[3]);
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length], length = Math.hypot(bx - ax, bz - az), n: PlanPoint = [(bz - az) / length * turn, (ax - bx) / length * turn], bays = Math.max(1, Math.round(length / 4.4));
    for (let bay = 0; bay <= bays; bay++) {
      const at = (t: number): PlanPoint => [ax + (bx - ax) * t, az + (bz - az) * t], [px, pz] = at(bay / bays);
      if (bay > 0 && bay < bays) { box(into.plain, [px + n[0] * .3, y + height / 2, pz + n[1] * .3], n, .8, height, .7, TRIM); box(into.plain, [px + n[0] * .3, top + .7, pz + n[1] * .3], n, .5, 1.6, .5, GOLD); }
      if (bay === bays) continue;
      const [x, z] = at((bay + .5) / bays);
      opening(into, x, y + 1.8, z, n, 1.9, 5.4); opening(into, x, y + 9.4, z, n, 1.7, 4.6);
    }
  });
}
const square = (x: number, z: number, half: number): PlanPoint[] => [[x - half, z - half], [x + half, z - half], [x + half, z + half], [x - half, z + half]];
/** Height of the main tower's generated shaft; the modelled lantern stands on it. */
export const MAIN_SHAFT_TOP = 68;
function mainShaft(into: CityFinish): void {
  const t = CITY_TOWERS.find(tower => tower.id === 'main-tower')!, body = square(t.x, t.z, t.half);
  prism(into.wall, body, t.base, MAIN_SHAFT_TOP, WALLS[2], WALLS[2]);
  for (const y of [53, 60, MAIN_SHAFT_TOP - .6]) prism(into.plain, offsetOutline(body, .45), y, y + .6, TRIM, TRIM);
  for (const [x, z] of square(t.x, t.z, t.half)) prism(into.plain, circle(x, z, 1.1, 8), t.base, MAIN_SHAFT_TOP + 1.5, GOLD, TRIM);
  for (const n of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const u of [-1.9, 1.9]) for (const y of [54.2, 61.2]) opening(into, t.x + n[0] * t.half - n[1] * u, y, t.z + n[1] * t.half + n[0] * u, n, 1.6, 4.8);
}

/** Every generated building of the white city. */
export function buildCityBuildings(into: CityFinish): void {
  const random = rng(4127);
  CITY_LOTS.forEach((lot, i) => {
    if (lot.y === 36) palace(into, lot);
    else if (MODELLED_LOTS.includes(i)) roofOver(into.slate, offsetOutline(lot.outline, -4), lot.y + lot.height * .62, linear('#8db2d4'));
    else if (lot.outline.length === 4) terrace(into, lot, random);
    else house(into, lot.outline, lot.y, lot.height, Math.floor(random() * 64));
  });
  mainShaft(into);
}
