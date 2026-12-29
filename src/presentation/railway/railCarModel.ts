import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { BENCH, CAR, DOORS, DOOR_HALF, SEATS_Z } from '../../domain/railway/railCar';
import type { Loop } from '../../domain/railway/timetable';
import { triangles, type Rgb } from '../city/cityGeometry';
import { linear } from '../city/cityBuildings';
import { toMesh } from '../city/cityWorld';
import { HERE, box, drawn } from './shapes';
import { BEAM } from './railwayTrack';

/** Each loop wears its own colour. */
export const LOOP_HEX: Readonly<Record<Loop, string>> = { inner: '#d29a2e', outer: '#2c62b8' };
export interface RailCarParts { readonly body: Mesh; readonly glass: Mesh; readonly light: Mesh; readonly leaf: Mesh; readonly pane: Mesh }

const SILL = .78, LINTEL = 2.28;

/** A car of 環島線 in its own axes (see `railCar.ts`), once for each loop: everything it is made of, to be instanced. */
export function createRailCarParts(scene: Scene): Record<Loop, RailCarParts> {
  const paint = new PBRMaterial('rail-car', scene); paint.roughness = .5; paint.metallic = 0; paint.environmentIntensity = .4; paint.backFaceCulling = false;
  const glass = new PBRMaterial('rail-car-glass', scene); glass.albedoColor = new Color3(.62, .78, .9); glass.alpha = .07; glass.roughness = .08; glass.metallic = 0; glass.environmentIntensity = .5; glass.backFaceCulling = false;
  const light = new StandardMaterial('rail-car-light', scene); light.disableLighting = true; light.emissiveColor = new Color3(1, .97, .88);
  const white = linear('#f3f1ea'), lining = linear('#e8e1d1'), dark = linear('#39424f'), floor = linear('#a98a62'), seat = linear('#2b4f8f'), seatEdge = linear('#cfa85a'), steel = linear('#c7ccd3'), roof = linear('#dfe4ea');
  const { halfWidth: W, halfLength: L, wall: T, height: H } = CAR;
  const build = (loop: Loop): RailCarParts => {
    const body = triangles(), panes = triangles(), lamps = triangles(), band: Rgb = linear(LOOP_HEX[loop]);
    const put = (at: [number, number, number], size: [number, number, number], color: Rgb, skip = '') => box(body, HERE, at, size, color, skip);
    put([0, -.17, 0], [2 * W, .34, 2 * L], dark); put([0, .006, 0], [2 * W - 2 * T, .012, 2 * L - 2 * T], floor, 'y-');
    // One flank: the panels under the windows, the posts between them, and the head over them, with gaps for the doors.
    const flank = (side: 1 | -1) => {
      const x = side * (W - T / 2), gaps = side < 0 ? DOORS : [], runs: [number, number][] = [];
      let z = -L; for (const d of gaps) { runs.push([z, d - DOOR_HALF]); z = d + DOOR_HALF; } runs.push([z, L]);
      for (const [a, b] of runs) {
        const middle = (a + b) / 2, length = b - a;
        put([x, SILL / 2, middle], [T, SILL, length], white); put([x + side * (T / 2 + .006), .46, middle], [.012, .2, length], band); put([x + side * (T / 2 + .006), .3, middle], [.012, .05, length], seatEdge);
        put([x - side * (T / 2 + .01), SILL / 2 + .1, middle], [.02, SILL - .1, length - .04], lining); put([x - side * (T / 2 + .05), SILL + .02, middle], [.14, .05, length], steel);
        const bays = Math.max(1, Math.round(length / 2.5));
        for (let k = 0; k <= bays; k++) put([x, (SILL + LINTEL) / 2, a + (length - .1) * k / bays + .05], [T, LINTEL - SILL, .1], white);
        box(panes, HERE, [x, (SILL + LINTEL) / 2, middle], [.02, LINTEL - SILL, length], white);
      }
      put([x, (LINTEL + H) / 2, 0], [T, H - LINTEL, 2 * L], white); put([x + side * (T / 2 + .006), LINTEL + .12, 0], [.012, .07, 2 * L], band);
      // Over the doors inside: a strip in the loop's colour.
      for (const d of gaps) { put([x - side * (T / 2 + .012), LINTEL + .1, d], [.02, .16, 2 * DOOR_HALF], band); for (const e of [-1, 1]) put([x - side * .1, 1.15, d + e * (DOOR_HALF + .06)], [.035, 2.2, .035], steel); }
    };
    flank(1); flank(-1);
    for (const end of [-1, 1]) {
      const z = end * (L - T / 2);
      put([0, SILL / 2 - .06, z], [2 * W - .02, SILL - .12, T], white); put([0, .46, z + end * (T / 2 + .006)], [2 * W, .2, .012], band); put([0, SILL - .02, z - end * (T / 2 + .04)], [2 * W - .3, .05, .12], steel);
      put([0, (LINTEL + H) / 2 + .05, z], [2 * W - .02, H - LINTEL - .1, T], white);
      for (const side of [-1, 1]) { put([side * (W - .1), (SILL + LINTEL) / 2, z], [.2, LINTEL - SILL + .2, T], white); box(lamps, HERE, [side * (W - .5), .24, z + end * (T / 2 + .02)], [.42, .12, .03], white); }
      box(panes, HERE, [0, (SILL + LINTEL) / 2, z], [2 * W - .4, LINTEL - SILL, .02], white);
    }
    // The roof curves over; the ceiling carries a line of light down each side.
    drawn(body, HERE, [[-W, H], [W, H], [W - .18, H + .24], [W - .8, H + .36], [-W + .8, H + .36], [-W + .18, H + .24]], -L, L, roof);
    put([0, H - .012, 0], [2 * W - 2 * T, .02, 2 * L - 2 * T], lining);
    for (const side of [-1, 1]) box(lamps, HERE, [side * 1.05, H - .035, 0], [.16, .03, 2 * L - 1.4], white);
    // The benches, back to back.
    put([0, .19, 0], [2 * BENCH.halfWidth - .3, .36, 2 * BENCH.halfLength - .2], dark); put([0, .4, 0], [2 * BENCH.halfWidth, .12, 2 * BENCH.halfLength], seat); put([0, .64, 0], [.16, .4, 2 * BENCH.halfLength], seat); put([0, .86, 0], [.2, .06, 2 * BENCH.halfLength + .04], seatEdge);
    for (const z of [...SEATS_Z.map(s => s + .525), SEATS_Z[0] - .525]) for (const side of [-1, 1]) put([side * .36, .468, z], [.5, .012, .03], seatEdge);
    for (const z of [-1, 1]) put([0, 1.4, z * (BENCH.halfLength + .06)], [.045, 2.7, .045], steel);
    // What it hangs by: two bogies in the beam.
    for (const z of [-.7, .7]) { put([0, H + .6, z * L], [.24, .6, .9], dark); put([0, BEAM.bottom + .3, z * L], [.24, .5, 1.7], dark); }
    const mesh = (name: string, source: typeof body, material: PBRMaterial | StandardMaterial) => { const m = toMesh(scene, `rail-car-${loop}-${name}`, source); m.unfreezeWorldMatrix(); m.material = material; m.isVisible = false; return m; };
    // A door leaf, by its middle; two to a door.
    const leaf = triangles(), pane = triangles(), half = DOOR_HALF / 2, tall = LINTEL;
    for (const [y, h] of [[.26, .52], [tall - .06, .12]] as const) box(leaf, HERE, [0, y, 0], [.06, h, 2 * half], white);
    for (const s of [-1, 1]) box(leaf, HERE, [0, tall / 2, s * (half - .04)], [.06, tall, .08], white);
    box(leaf, HERE, [-.034, .46, 0], [.012, .2, 2 * half], band); box(pane, HERE, [0, (tall + .46) / 2, 0], [.02, tall - .6, 2 * half - .12], white);
    return { body: mesh('body', body, paint), glass: mesh('glass', panes, glass), light: mesh('light', lamps, light), leaf: mesh('leaf', leaf, paint), pane: mesh('pane', pane, glass) };
  };
  return { inner: build('inner'), outer: build('outer') };
}
