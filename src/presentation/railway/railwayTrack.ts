import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { LINE_LENGTH, TRACK_OFFSET, linePoint } from '../../domain/railway/islandLine';
import { PILLARS, PORTAL_HALF } from '../../domain/railway/pillars';
import { regionHeight } from '../../domain/region/regionLayout';
import { quad, triangles, type P3, type Rgb, type Triangles } from '../city/cityGeometry';
import { createFinish, linear } from '../city/cityBuildings';
import { createFinishMeshes, solidMesh } from '../city/cityWorld';
import { box, drawn, frameAt, type Frame } from './shapes';

/** The beam's underside, over the cars' floor, its height and half its width. */
export const BEAM = { bottom: 3.75, height: 1, half: .48 } as const;
export const RAIL_COLORS = { beam: linear('#e9edf2'), under: linear('#8f9cae'), stone: linear('#dad0bd'), trim: linear('#e6dfd0'), blue: linear('#2f5f9e'), gold: linear('#c79a45') } as const;

/** One track's beam: a box girder, open along the middle of its underside for the hangers. */
function beam(into: Triangles, side: 1 | -1): void {
  const { half, height } = BEAM, step = 4, count = Math.round(LINE_LENGTH / step);
  const ring = (i: number): { at: (across: number, up: number) => P3; across: (d: number, up: number) => P3 } => {
    const p = linePoint(i * LINE_LENGTH / count), cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
    return { at: (a, u) => [p.x + (side * TRACK_OFFSET + a) * cos, p.floor + BEAM.bottom + u, p.z - (side * TRACK_OFFSET + a) * sin], across: (d, u) => [d * cos, u, -d * sin] };
  };
  // Across and up, with the way each face looks, and its colour.
  const faces: readonly (readonly [ax: number, au: number, bx: number, bu: number, ox: number, ou: number, color: Rgb])[] = [
    [-half, 0, -half, height, -1, 0, RAIL_COLORS.beam], [half, 0, half, height, 1, 0, RAIL_COLORS.beam], [-half, height, half, height, 0, 1, RAIL_COLORS.beam],
    [-half, 0, -.14, 0, 0, -1, RAIL_COLORS.under], [.14, 0, half, 0, 0, -1, RAIL_COLORS.under], [-.14, .5, .14, .5, 0, -1, RAIL_COLORS.under],
    // A line of blue low on each flank.
    [-half - .015, .12, -half - .015, .3, -1, 0, RAIL_COLORS.blue], [half + .015, .12, half + .015, .3, 1, 0, RAIL_COLORS.blue],
  ];
  let a = ring(0);
  for (let i = 1; i <= count; i++) { const b = ring(i % count); for (const [ax, au, bx, bu, ox, ou, color] of faces) quad(into, a.at(ax, au), a.at(bx, bu), b.at(bx, bu), b.at(ax, au), a.across(ox, ou), color); a = b; }
}

/** The beams all the way round and the pillars they hang from. The stations bring their own frames. */
export function createRailwayTrack(scene: Scene): { readonly meshes: Mesh[] } {
  const finish = createFinish(), solid = triangles(), { stone, trim, blue, gold, beam: steel } = RAIL_COLORS;
  beam(finish.plain, 1); beam(finish.plain, -1);
  const head = BEAM.bottom + BEAM.height;
  /** A stepped stone foot and a slim shaft, `x` metres across the line. */
  const column = (frame: Frame, floor: number, x: number) => {
    const at = (dx: number, dz: number) => { const [px, , pz] = frame.point([x + dx, 0, dz]); return regionHeight(px, pz); };
    const lowest = Math.min(at(1.2, 1.2), at(-1.2, 1.2), at(1.2, -1.2), at(-1.2, -1.2)), foot = lowest - .6 - floor, base = Math.max(at(0, 0) + .9, -2.4) - floor;
    box(finish.wall, frame, [x, (foot + base) / 2, 0], [2.3, base - foot, 2.6], stone, 'y-'); box(finish.wall, frame, [x, base + .14, 0], [2.6, .28, 2.9], trim);
    drawn(finish.wall, { point: ([a, b, c]) => frame.point([x + c, a, b]), way: ([a, b, c]) => frame.way([c, a, b]) }, [[base + .28, -.72], [base + .28, .72], [head - .4, .5], [head - .4, -.5]], -.58, .58, trim);
    box(finish.plain, frame, [x, base + .95, 0], [1.22, .12, 1.52], gold); box(finish.plain, frame, [x, head - .75, 0], [1.24, .5, 1.1], blue);
    box(solid, frame, [x, (foot + head) / 2, 0], [1.7, head - foot, 2], stone);
  };
  for (const { at, portal } of PILLARS) {
    const p = linePoint(at), frame = frameAt(p.x, p.floor, p.z, p.yaw);
    if (portal) {
      for (const side of [-1, 1]) { column(frame, p.floor, side * PORTAL_HALF); drawn(finish.plain, frame, [[side * (PORTAL_HALF - .5), head - 1.1], [side * (PORTAL_HALF - .5), head], [side * (PORTAL_HALF - 1.7), head]], -.2, .2, steel); }
      box(finish.plain, frame, [0, head + .3, 0], [2 * PORTAL_HALF + 1.3, .62, .9], steel); continue;
    }
    // Arms from the shaft, up between the cars, out over both beams.
    column(frame, p.floor, 0);
    drawn(finish.plain, frame, [[-TRACK_OFFSET - .75, head], [TRACK_OFFSET + .75, head], [TRACK_OFFSET + .55, head + .34], [.9, head + .95], [-.9, head + .95], [-TRACK_OFFSET - .55, head + .34]], -.42, .42, steel);
    for (const side of [-1, 1]) drawn(finish.plain, frame, [[side * .55, head - 1], [side * .55, head], [side * 4.4, head], [side * 4.4, head - .16]], -.2, .2, steel);
  }
  solidMesh(scene, 'railway-pillars-solid', solid);
  return { meshes: createFinishMeshes(scene, 'railway', finish, 220) };
}
