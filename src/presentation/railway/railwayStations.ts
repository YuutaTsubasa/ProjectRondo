import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate';
import { STATIONS, TRACK_OFFSET, type StationId } from '../../domain/railway/islandLine';
import { DOOR_HALF } from '../../domain/railway/railCar';
import { GATES, PLATFORM, STAIRS, STAIR_FOOT, stairLength } from '../../domain/railway/stationPlan';
import { LOOPS, LOOP_NAMES, nextTrain, type Loop } from '../../domain/railway/timetable';
import { regionHeight } from '../../domain/region/regionLayout';
import { triangles } from '../city/cityGeometry';
import { createFinish, linear } from '../city/cityBuildings';
import { createFinishMeshes, solidMesh, toMesh } from '../city/cityWorld';
import { box, drawn, frameAt } from './shapes';
import { BEAM, RAIL_COLORS } from './railwayTrack';
import { LOOP_HEX } from './railCarModel';

/** The roof and the banners of each station, in its own town's colours. */
const ACCENTS: Readonly<Record<StationId, readonly [roof: string, trim: string]>> = {
  'white-city': ['#456fa3', '#2f5f9e'], 'ice-town': ['#8fb9d6', '#4f8fc0'], oasis: ['#c98a4b', '#b5622f'], 'hot-spring': ['#8f3f38', '#b0463c'], 'fairy-village': ['#5d8a4a', '#3f7a45'],
};
const FACE = '"Noto Sans TC", "Microsoft JhengHei", sans-serif', SERIF = '"Rondo Chapter Serif", "Noto Serif TC", serif';
/** Where the screens along the platform's edges stand, and how high they are. */
const SCREEN = PLATFORM.halfWidth - .12, SCREEN_TOP = 2.5, GATE_HALF = DOOR_HALF + .08;

export interface RailwayStations {
  readonly meshes: Mesh[];
  /** Whether a station's gates are drawn; they stay solid. */
  showGates(station: number, on: boolean): void;
  /** Slides a platform's gates: `open` is 0 shut to 1 open. While shut they are solid. */
  gates(station: number, loop: Loop, open: number): void;
  /** Rewrites a station's boards: how long until each loop's next train. */
  announce(station: number, seconds: number): void;
}

export function createRailwayStations(scene: Scene): RailwayStations {
  const glass = new PBRMaterial('station-glass', scene); glass.albedoColor = new Color3(.66, .82, .92); glass.alpha = .2; glass.roughness = .1; glass.metallic = 0; glass.environmentIntensity = .5; glass.backFaceCulling = false;
  const metal = new PBRMaterial('station-metal', scene); metal.roughness = .5; metal.metallic = 0; metal.environmentIntensity = .4; metal.backFaceCulling = false;
  const meshes: Mesh[] = [], steel = linear('#dfe4ea'), dark = linear('#39424f'), yellow = linear('#d8b23f'), glow = new Color3(.16, .16, .16);
  // One gate leaf, shared: a steel frame and its glass.
  const leafSteel = triangles(), leafGlass = triangles(), here = frameAt(0, 0, 0, 0), half = GATE_HALF / 2;
  box(leafSteel, here, [0, .22, 0], [.07, .44, 2 * half], steel); box(leafSteel, here, [0, SCREEN_TOP - .1, 0], [.07, .2, 2 * half], steel); for (const s of [-1, 1]) box(leafSteel, here, [0, SCREEN_TOP / 2, s * (half - .04)], [.07, SCREEN_TOP, .08], steel);
  box(leafGlass, here, [0, SCREEN_TOP / 2 + .1, 0], [.02, SCREEN_TOP - .6, 2 * half - .12], steel);
  const leafMesh = toMesh(scene, 'station-gate', leafSteel), leafPane = toMesh(scene, 'station-gate-glass', leafGlass);
  for (const [m, material] of [[leafMesh, metal], [leafPane, glass]] as const) { m.unfreezeWorldMatrix(); m.material = material; m.isVisible = false; }

  const stations = STATIONS.map((station, index) => {
    const finish = createFinish(), solid = triangles(), panes = triangles(), { stone, trim, blue, gold, beam } = RAIL_COLORS;
    const [roofHex, accentHex] = ACCENTS[station.id], roof = linear(roofHex), accent = linear(accentHex);
    const frame = frameAt(station.x, station.floor, station.z, station.yaw), { halfLength: L, halfWidth: W } = PLATFORM, way = station.stairs;
    const ground = (x: number, z: number) => { const [wx, , wz] = frame.point([x, 0, z]); return regionHeight(wx, wz) - station.floor; };
    // The platform: paved, with a kerb, a yellow line to stand behind, and a blue band along its edge.
    box(finish.paving, frame, [0, -.2, 0], [2 * W - .7, .4, 2 * L], trim); for (const s of [-1, 1]) {
      box(finish.wall, frame, [s * (W - .175), -.2, 0], [.35, .402, 2 * L], trim); box(finish.plain, frame, [s * (W - .75), .004, 0], [.16, .012, 2 * L - .6], yellow, 'y-');
      box(finish.wall, frame, [s * (W - .5), -.62, 0], [.6, .5, 2 * L], stone); box(finish.plain, frame, [s * (W + .01), -.24, 0], [.03, .14, 2 * L], blue);
    }
    box(finish.wall, frame, [0, -.62, 0], [2 * W - 1.2, .4, 2 * L - .4], stone);
    // Out to the cars' sill, so nobody slips down between.
    box(solid, frame, [0, -.4, 0], [2 * (W + .5), .8, 2 * L], stone);
    for (const z of [-L * .72, 0, L * .72]) { const foot = ground(0, z) - .6; box(finish.wall, frame, [0, (foot - .8) / 2, z], [3.2, -.8 - foot, 1.5], stone); box(finish.wall, frame, [0, -1, z], [4.6, .4, 1.8], trim); box(finish.wall, frame, [0, foot + 1, z], [3.6, .8, 1.9], trim); box(solid, frame, [0, (foot - .8) / 2, z], [3.2, -.8 - foot, 1.5], stone); }

    // The stairs, and their walls.
    const run = stairLength(station), rise = station.floor - STAIR_FOOT[station.id], steps = Math.round(rise / .18), tread = run / steps;
    for (let k = 0; k < steps; k++) { const top = -rise * (k + 1) / steps + rise / steps, z = way * (L + tread * (k + .5)); box(finish.paving, frame, [0, top - .3, z], [2 * STAIRS.halfWidth, .6, tread + .02], k % 2 ? trim : stone); }
    const sloped = (d: number, y: number): [number, number] => [way * (L + d), -d * STAIRS.slope + y];
    const slab = (into: typeof solid, x: number, w: number, from: number, to: number, color: typeof stone, a = 0, b = run) => {
      const [z0, t0] = sloped(a, to), [z1, t1] = sloped(b, to), [, b0] = sloped(a, from), [, b1] = sloped(b, from);
      drawn(into, { point: ([p, q, r]) => frame.point([r, q, p]), way: ([p, q, r]) => frame.way([r, q, p]) }, [[z0, b0], [z1, b1], [z1, t1], [z0, t0]], x - w / 2, x + w / 2, color);
    };
    slab(finish.wall, 0, 2 * STAIRS.halfWidth, -1.1, -.5, stone);
    for (const s of [-1, 1]) { const x = s * (STAIRS.halfWidth + .16); slab(finish.wall, x, .32, -.9, .95, stone, 0, run + .1); slab(finish.wall, x, .44, .95, 1.09, trim, 0, run + .1); slab(solid, x, .32, -1, 5, stone, 0, run + .1); }
    slab(solid, 0, 2 * STAIRS.halfWidth + .6, -1, 0, stone, -.02, run + .3);
    for (let d = 7; d < run - 5; d += 9) { const foot = ground(0, way * (L + d)) - .6, top = -d * STAIRS.slope - 1; if (top - foot > 1.6) box(finish.wall, frame, [0, (foot + top) / 2, way * (L + d)], [2.6, top - foot, 1.1], stone); }
    // Newels at the foot, with the station's lamps.
    for (const s of [-1, 1]) { const z = way * (L + run + .35), y = -rise; box(finish.wall, frame, [s * (STAIRS.halfWidth + .2), y + .7, z], [.62, 2, .62], trim); box(finish.plain, frame, [s * (STAIRS.halfWidth + .2), y + 1.78, z], [.74, .16, .74], gold); }

    // The ends: a wall at the far one, short wings beside the stairs at the other.
    const wing = (x: number, w: number, z: number) => { box(finish.wall, frame, [x, .5, z], [w, 1, .3], stone); box(finish.wall, frame, [x, 1.05, z], [w, .14, .42], trim); box(panes, frame, [x, 1.8, z], [w, 1.4, .04], steel); box(solid, frame, [x, 2.4, z], [w, 4.8, .3], stone); };
    wing(0, 2 * W, -way * (L - .15)); for (const s of [-1, 1]) wing(s * (W + STAIRS.halfWidth + .3) / 2, W - STAIRS.halfWidth - .3, way * (L - .15));

    // Glass screens along both edges, with gates where the car doors stop.
    for (const s of [-1, 1]) {
      const x = s * SCREEN; let z = -L + .3;
      const screen = (to: number) => {
        if (to - z < .2) { z = to; return; }
        const middle = (z + to) / 2, length = to - z, bays = Math.max(1, Math.round(length / 2.6));
        box(finish.plain, frame, [x, .22, middle], [.12, .44, length], steel); box(panes, frame, [x, SCREEN_TOP / 2 + .1, middle], [.03, SCREEN_TOP - .6, length], steel); box(solid, frame, [x, 2.4, middle], [.14, 4.8, length], stone);
        for (let k = 0; k <= bays; k++) box(finish.plain, frame, [x, SCREEN_TOP / 2, z + (length - .1) * k / bays + .05], [.14, SCREEN_TOP, .1], steel);
      };
      for (const gate of GATES) { screen(gate - GATE_HALF); z = gate + GATE_HALF; }
      screen(L - .3);
      box(finish.plain, frame, [x, SCREEN_TOP + .14, 0], [.24, .28, 2 * L - .4], steel); box(finish.plain, frame, [x - s * .13, SCREEN_TOP + .14, 0], [.02, .1, 2 * L - .4], linear(LOOP_HEX[s > 0 ? 'inner' : 'outer']));
    }

    // Frames over both tracks carry the beams, and a pitched roof stands on them.
    const outside = TRACK_OFFSET + 3.1, head = BEAM.bottom + BEAM.height, eaves = head + .5, frames = [-L + 2, 0, L - 2]; if (run > 24) frames.push(way * (L + run * .55));
    for (const z of frames) {
      for (const s of [-1, 1]) {
        const foot = ground(s * outside, z) - .8; box(finish.wall, frame, [s * outside, (foot + head) / 2, z], [.9, head - foot, 1], stone); box(finish.wall, frame, [s * outside, foot + 1.5, z], [1.4, 1.6, 1.5], trim); box(finish.wall, frame, [s * outside, head - .3, z], [1.15, .3, 1.25], trim); box(finish.plain, frame, [s * outside, head - .6, z], [.94, .12, 1.04], gold);
        box(solid, frame, [s * outside, (foot + head) / 2, z], [.9, head - foot, 1], stone);
        drawn(finish.plain, frame, [[s * (outside - .4), head - 1.1], [s * (outside - .4), head], [s * (outside - 1.7), head]], z - .16, z + .16, beam);
      }
      box(finish.plain, frame, [0, head + .25, z], [2 * outside + .9, .5, .7], beam);
      if (Math.abs(z) < L) drawn(finish.plain, frame, [[-outside, head + .5], [outside, head + .5], [0, head + 3]], z - .12, z + .12, beam);
    }
    const reach = outside + 1.1, ridge = 3.4, slope = (ridge - .1) / reach;
    for (const s of [-1, 1]) drawn(finish.slate, frame, [[0, eaves + ridge - .5], [s * reach, eaves - .4 + .02], [s * reach, eaves - .22], [0, eaves + ridge - .3]], -L - 1.2, L + 1.2, roof);
    box(finish.plain, frame, [0, eaves + ridge - .26, 0], [.5, .22, 2 * L + 2.6], gold); for (const s of [-1, 1]) box(finish.plain, frame, [s * reach, eaves - .3, 0], [.18, .34, 2 * L + 2.5], accent);
    for (const z of [-1, 1]) drawn(finish.wall, frame, [[-reach + .4, eaves - .2], [reach - .4, eaves - .2], [0, eaves - .2 + slope * (reach - .4)]], z * (L + .8) - .1, z * (L + .8) + .1, trim);
    // Benches down the middle, and lamps under the roof.
    for (const z of [-7.4, 7.4]) { box(finish.wall, frame, [0, .22, z], [.7, .44, 3], stone); box(finish.plain, frame, [0, .47, z], [.9, .07, 3.2], linear('#8a6644')); box(solid, frame, [0, .25, z], [.9, .5, 3.2], stone); }

    const own = createFinishMeshes(scene, `station-${station.id}`, finish), pane = toMesh(scene, `station-${station.id}-glass`, panes); pane.material = glass;
    solidMesh(scene, `station-${station.id}-solid`, solid);
    meshes.push(...own, pane);

    // The boards: the station's name over the foot of the stairs, over the track side, and the trains' times on the platform.
    const board = (name: string, width: number, height: number, at: readonly [number, number, number], yaw: number, pixels: number) => {
      const texture = new DynamicTexture(`station-${station.id}-${name}`, { width: pixels, height: Math.round(pixels * height / width) }, scene, true), material = new StandardMaterial(`station-${station.id}-${name}`, scene), plane = CreatePlane(`station-${station.id}-${name}`, { width, height, sideOrientation: Mesh.BACKSIDE }, scene), [x, y, z] = frame.point(at);
      texture.anisotropicFilteringLevel = 8; material.diffuseTexture = texture; material.emissiveColor = glow; material.specularColor = Color3.Black(); plane.material = material; plane.position.set(x, y, z); plane.rotation.y = station.yaw + yaw; plane.isPickable = false; plane.freezeWorldMatrix(); meshes.push(plane);
      return texture;
    };
    const write = (texture: DynamicTexture, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => { const ctx = texture.getContext() as CanvasRenderingContext2D | null, { width, height } = texture.getSize(); if (!ctx) return; draw(ctx, width, height); texture.update(); };
    const plate = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#f6f2e6'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = accentHex; ctx.fillRect(0, h * .84, w, h * .16); ctx.fillStyle = '#c79a45'; ctx.fillRect(0, h * .81, w, h * .03);
      ctx.fillStyle = '#1d2f55'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${h * .4}px ${SERIF}`; ctx.fillText(station.name, w / 2, h * .33); ctx.font = `700 ${h * .13}px ${FACE}`; ctx.fillText(station.english, w / 2, h * .66);
    };
    const gable = way > 0 ? 0 : Math.PI;
    const signs = [board('name-stairs', 6, 1.5, [0, eaves + 1, way * (L + .92)], gable, 1024), board('name-end', 6, 1.5, [0, eaves + 1, -way * (L + .92)], gable + Math.PI, 1024), board('name-platform', 3, .75, [0, 1.95, -way * (L - .32)], gable, 768)];
    // Hung over the platform, read from both ends.
    const times = [0, Math.PI].map(turn => board(`times-${turn ? 'b' : 'a'}`, 3.4, .95, [0, 3.25, turn ? -.07 : .07], turn, 1024));
    { const hang = triangles(); box(hang, frame, [0, 3.25, 0], [3.5, 1.05, .1], dark); for (const s of [-1, 1]) box(hang, frame, [s * 1.4, 4.1, 0], [.06, .9, .06], dark); const m = toMesh(scene, `station-${station.id}-hanger`, hang); m.material = metal; meshes.push(m); }
    for (const texture of signs) write(texture, plate);
    void document.fonts?.load(`900 100px ${SERIF}`, station.name).then(() => { if (!scene.isDisposed) for (const texture of signs) write(texture, plate); }).catch(() => {});

    // Gates: four leaves' worth on each side, sliding along the screens.
    const sides = (['inner', 'outer'] as const).map(loop => {
      const s = loop === 'inner' ? 1 : -1, leaves = GATES.flatMap(gate => [-1, 1].map(e => {
        const parts = [leafMesh, leafPane].map(source => { const leaf = source.createInstance(`gate-${station.id}-${loop}`); leaf.rotation.y = station.yaw; leaf.isPickable = false; return leaf; });
        const slide = (open: number) => { const [x, y, z] = frame.point([s * (SCREEN - .13 * Math.min(1, open * 8)), 0, gate + e * (half + open * GATE_HALF * .96)]); for (const leaf of parts) leaf.position.set(x, y, z); };
        slide(0); return { slide, parts };
      }));
      let shut: PhysicsAggregate | null = null, now = 0, shown = true;
      const bar = () => { const t = triangles(); for (const gate of GATES) box(t, frame, [s * SCREEN, 2.4, gate], [.14, 4.8, 2 * GATE_HALF], stone); return solidMesh(scene, `station-${station.id}-gates-${loop}`, t); };
      shut = bar();
      return { show(on: boolean) { if (on !== shown) { shown = on; for (const { parts } of leaves) for (const leaf of parts) leaf.setEnabled(on); } }, move(open: number) {
        if (open !== now) { now = open; for (const { slide } of leaves) slide(open); }
        // Solid until the train's doors are well open, and again as they start to shut.
        if (open > .7 && shut) { shut.transformNode.dispose(); shut.dispose(); shut = null; } else if (open <= .7 && !shut) shut = bar();
      } };
    });
    let shown = '';
    const next = (loop: Loop) => { const n = STATIONS.length; return STATIONS[(index + (loop === 'inner' ? 1 : n - 1)) % n]; };
    const announce = (seconds: number) => {
      const rows = LOOPS.map(loop => { const wait = nextTrain(loop, index, seconds); return { loop, text: wait <= 0 ? '停靠中' : wait < 12 ? '即將進站' : `約 ${Math.ceil(wait / 5) * 5} 秒` }; }), key = rows.map(r => r.text).join();
      if (key === shown) return; shown = key;
      times.forEach((texture, side) => write(texture, (ctx, w, h) => {
        ctx.fillStyle = '#16233f'; ctx.fillRect(0, 0, w, h); ctx.textBaseline = 'middle';
        rows.forEach(({ loop, text }, row) => {
          // The arrow points to the side its train stops at, for whoever reads this face.
          const y = h * (.27 + row * .46), left = (loop === 'inner') === (side === 1), arrow = left ? '◀' : '▶';
          ctx.fillStyle = LOOP_HEX[loop]; ctx.fillRect(w * .02, y - h * .19, w * .2, h * .38); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `800 ${h * .2}px ${FACE}`; ctx.fillText(`${left ? `${arrow} ` : ''}${LOOP_NAMES[loop].name}${left ? '' : ` ${arrow}`}`, w * .12, y);
          ctx.textAlign = 'left'; ctx.font = `700 ${h * .2}px ${FACE}`; ctx.fillText(`往 ${next(loop).name}`, w * .25, y); ctx.textAlign = 'right'; ctx.fillStyle = '#ffd98a'; ctx.fillText(text, w * .975, y);
        });
      }));
    };
    announce(0);
    return { sides, announce };
  });
  return {
    meshes,
    showGates: (station, on) => { for (const side of stations[station].sides) side.show(on); },
    gates: (station, loop, open) => stations[station].sides[loop === 'inner' ? 0 : 1].move(open),
    announce: (station, seconds) => stations[station].announce(seconds),
  };
}
