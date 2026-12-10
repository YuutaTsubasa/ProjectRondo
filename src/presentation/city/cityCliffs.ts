import { CITY_CLIFFS, FOUNDATION_Y, type PlanPoint } from '../../domain/city/cityPlan';
import { linear } from './cityBuildings';
import { signedArea, type P3, type Rgb, type Triangles } from './cityGeometry';

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const ease = (t: number) => t * t * (3 - 2 * t);
/** Smooth noise between 0 and 1, about one swell per metre. */
export function noise(x: number, y: number, z: number): number {
  const [ix, iy, iz] = [x, y, z].map(Math.floor), [fx, fy, fz] = [x - ix, y - iy, z - iz].map(ease), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const row = (dy: number, dz: number) => mix(hash(ix, iy + dy, iz + dz), hash(ix + 1, iy + dy, iz + dz), fx);
  return mix(mix(row(0, 0), row(1, 0), fy), mix(row(0, 1), row(1, 1), fy), fz);
}
const ROCKS = ['#a79a83', '#968b78', '#b3a78f', '#8a8274'].map(linear), MOSS = linear('#6d7a4c');
/** Beds of different stone, lighter and darker by patches, with moss where the noise lets it grow. */
function tint([x, y, z]: P3): Rgb {
  const bed = (y + x * .05 - z * .03) / 2.6, i = Math.floor(bed), t = ease(Math.max(0, Math.min(1, (bed - i - .7) / .3))), stone = (k: number) => ROCKS[Math.floor(hash(k, 11, 5) * ROCKS.length)];
  const light = .86 + noise(x * .5, y * .5, z * .5) * .28, moss = Math.max(0, Math.min(.75, (noise(x * .16, y * .45, z * .16) - .66) * 6));
  return stone(i).map((value, k) => ((value + (stone(i + 1)[k] - value) * t) * (1 - moss) + MOSS[k] * moss) * light) as unknown as Rgb;
}
/** How far the rock stands out from the smooth collision face: beds of stone with clefts between them, never past it by more than a step. */
function relief(x: number, y: number, z: number, below: number): number {
  const tilt = y + x * .05 - z * .03, bed = Math.floor(tilt / 2.6), step = hash(bed, 3, 7) * .9;
  const cleft = Math.max(0, .3 - Math.abs(noise(x * .13, y * .02, z * .13) - .5)) * -2.6;
  const out = step + noise(x * .35, y * .3, z * .35) * 1.5 + cleft - 1.35;
  return Math.max(-.2 * below, Math.min(.35, below * .2, out));
}
/** The cliffs under the upper town and the overlook, drawn as rock. Collision keeps the smooth faces of cityGeometry. */
export function buildCliffs(into: Triangles): void {
  for (const { top, topY, foot, footY } of CITY_CLIFFS) {
    const turn = Math.sign(signedArea(top)), count = top.length;
    const normal = (i: number): PlanPoint => { const [ax, az] = top[(i + count) % count], [bx, bz] = top[(i + 1) % count], l = Math.hypot(bx - ax, bz - az); return [(bz - az) / l * turn, (ax - bx) / l * turn]; };
    // Corners lean half way between their two faces, so neighbouring faces share the same edge.
    const corner = (i: number): PlanPoint => { const a = normal(i - 1), b = normal(i), l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    top.forEach((a, i) => {
      const j = (i + 1) % count, b = top[j], c = foot[i], d = foot[j], na = corner(i), nb = corner(j), columns = Math.ceil(Math.hypot(d[0] - c[0], d[1] - c[1]) / 2.1), rows = Math.ceil((topY - footY) / 1.3), facing = normal(i);
      const at = (u: number, v: number): P3 => {
        const s = u / columns, t = v / rows, y = topY + (footY - topY) * t, lerp = (k: 0 | 1) => (a[k] + (b[k] - a[k]) * s) * (1 - t) + (c[k] + (d[k] - c[k]) * s) * t;
        const x = lerp(0), z = lerp(1), out = relief(x, y, z, topY - y);
        return [x + (na[0] + (nb[0] - na[0]) * s) * out, y, z + (na[1] + (nb[1] - na[1]) * s) * out];
      };
      // Every corner carries the whole face's normal, which lays the texture out without breaks; createFinishMeshes then rounds the light over the relief.
      const put = (points: readonly P3[]) => { for (const k of turn > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { into.positions.push(...points[k]); into.normals.push(facing[0], 0, facing[1]); into.colors.push(...tint(points[k]), 1); } };
      for (let u = 0; u < columns; u++) {
        for (let v = 0; v < rows; v++) put([at(u, v), at(u + 1, v), at(u + 1, v + 1), at(u, v + 1)]);
        const p = at(u, rows), q = at(u + 1, rows);
        put([p, q, [q[0], FOUNDATION_Y, q[2]], [p[0], FOUNDATION_Y, p[2]]]);
      }
    });
  }
}
