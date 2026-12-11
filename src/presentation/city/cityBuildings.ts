import { CITY_LOTS, CITY_TOWERS, circle, type PlanPoint } from '../../domain/city/cityPlan';
import { cap, prism, quad, signedArea, triangles, walls, type P3, type Rgb, type Triangles } from './cityGeometry';

/** Triangles by the stonework they are drawn with; vertex colours are linear tints. */
export interface CityFinish { readonly wall: Triangles; readonly paving: Triangles; readonly slate: Triangles; readonly rock: Triangles; readonly plain: Triangles }
export const createFinish = (): CityFinish => ({ wall: triangles(), paving: triangles(), slate: triangles(), rock: triangles(), plain: triangles() });
export const linear = (hex: string): Rgb => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as unknown as Rgb;

const WALLS = ['#ddd3c2', '#d6cab4', '#e2dacb', '#cfc4b1'].map(linear), TRIM = linear('#e8e0d1'), GLASS = linear('#2c4f74'), GOLD = linear('#b8985a');
const ROOFS = ['#4f7fb4', '#456fa3', '#5c8cbd', '#3c6496'].map(linear);

const centre = (outline: readonly PlanPoint[]): PlanPoint => [outline.reduce((s, p) => s + p[0], 0) / outline.length, outline.reduce((s, p) => s + p[1], 0) / outline.length];
/** Moves every edge of a convex outline outward by `by` metres (inward when negative). */
export function offsetOutline(outline: readonly PlanPoint[], by: number): PlanPoint[] {
  const turn = Math.sign(signedArea(outline)), count = outline.length;
  const normal = (i: number) => { const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % count], l = Math.hypot(bx - ax, bz - az); return [(bz - az) / l * turn, (ax - bx) / l * turn] as const; };
  return outline.map(([x, z], i) => { const a = normal((i + count - 1) % count), b = normal(i), k = by / Math.max(.3, 1 + a[0] * b[0] + a[1] * b[1]); return [x + (a[0] + b[0]) * k, z + (a[1] + b[1]) * k] as const; });
}

/** An arched window (or a door, from the ground) standing just proud of a wall. `n` is the wall's outward normal. */
export function opening(into: CityFinish, x: number, y: number, z: number, n: PlanPoint, width: number, height: number, glass: Rgb = GLASS): void {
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

/** The palace's core behind its modelled wings (cityDressing), with the main tower rising out of it. */
function palace(into: CityFinish, lot: (typeof CITY_LOTS)[number]): void {
  const outline = offsetOutline(lot.outline, -4.5), top = lot.y + lot.height, middle = centre(outline), upper = outline.map(([x, z]): PlanPoint => [middle[0] + (x - middle[0]) * .74, middle[1] + (z - middle[1]) * .74]);
  prism(into.wall, outline, lot.y - 1, top, WALLS[2], WALLS[2]);
  walls(into.slate, upper, top + 5, outline, top, ROOFS[3]); cap(into.slate, upper, top + 5, ROOFS[3]);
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

/** What is generated of the white city's buildings: the modelled ones (cityDressing) front every lot and leave its middle open. */
export function buildCityBuildings(into: CityFinish): void {
  for (const lot of CITY_LOTS) {
    if (lot.y === 36) palace(into, lot);
    // The houses of a narrow lot stand back to back.
    else if (Math.min(...lot.outline.map((p, i) => Math.hypot(p[0] - lot.outline[(i + 1) % lot.outline.length][0], p[1] - lot.outline[(i + 1) % lot.outline.length][1]))) > 8.5) roofOver(into.slate, offsetOutline(lot.outline, lot.y === 30 ? -6 : -4), lot.y + lot.height * .62, linear('#8db2d4'));
  }
  mainShaft(into);
}
