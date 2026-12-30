import { quad, type P3, type Rgb, type Triangles } from '../city/cityGeometry';

/** Somewhere to build: its own axes, turned by `yaw`, or bent any other way. */
export interface Frame { readonly point: (p: P3) => P3; readonly way: (d: P3) => P3 }
export const frameAt = (x: number, y: number, z: number, yaw: number): Frame => {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), way = ([a, b, c]: P3): P3 => [a * cos + c * sin, b, c * cos - a * sin];
  return { way, point: p => { const [a, b, c] = way(p); return [x + a, y + b, z + c]; } };
};
export const HERE = frameAt(0, 0, 0, 0);

/** A box by its middle and its size along each axis; `skip` leaves out faces that are never seen, as 'x-', 'y+'... */
export function box(into: Triangles, frame: Frame, [x, y, z]: P3, [w, h, d]: P3, color: Rgb, skip = ''): void {
  const at = (sx: number, sy: number, sz: number): P3 => frame.point([x + sx * w / 2, y + sy * h / 2, z + sz * d / 2]);
  for (const s of [-1, 1]) {
    const sign = s < 0 ? '-' : '+';
    if (!skip.includes(`x${sign}`)) quad(into, at(s, -1, -1), at(s, 1, -1), at(s, 1, 1), at(s, -1, 1), frame.way([s, 0, 0]), color);
    if (!skip.includes(`y${sign}`)) quad(into, at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1), frame.way([0, s, 0]), color);
    if (!skip.includes(`z${sign}`)) quad(into, at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s), frame.way([0, 0, s]), color);
  }
}
/** A shape seen from the end, as points across and up in turn, drawn out along the frame's Z. */
export function drawn(into: Triangles, frame: Frame, outline: readonly (readonly [x: number, y: number])[], from: number, to: number, color: Rgb, ends = true): void {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length], nx = by - ay, ny = ax - bx, out = nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0 ? -1 : 1;
    quad(into, frame.point([ax, ay, from]), frame.point([bx, by, from]), frame.point([bx, by, to]), frame.point([ax, ay, to]), frame.way([nx * out, ny * out, 0]), color);
    if (ends && i > 0 && i < outline.length - 1) for (const [z, s] of [[from, -1], [to, 1]] as const) {
      const [ox, oy] = outline[0]; quad(into, frame.point([ox, oy, z]), frame.point([ax, ay, z]), frame.point([bx, by, z]), frame.point([bx, by, z]), frame.way([0, 0, s]), color);
    }
  });
}
