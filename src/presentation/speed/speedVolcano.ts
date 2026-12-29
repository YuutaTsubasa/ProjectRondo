import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { DreamScene, Obstacle } from '../../domain/speed/speedStage';
import type { SpeedRun } from '../../domain/speed/speedRun';
import { rng } from '../../domain/math/rng';
import { createMasonry } from '../babylon/masonry';
import { grassMaterial, grassMesh, rockMesh } from '../babylon/scatter';
import { applyWind } from '../babylon/wind';
import { SPEED_SEA_Y, propObstacle, type SpeedKit } from './speedKit';
import { merge } from './speedMerge';
import { circledTower, type SceneryModels } from './speedScenery';
import { SWING, hash, hideInHaze } from './speedDream';
import { STRETCH, scatter, type Place } from './speedOutdoors';
import { drawn, earthMaterial, smooth, tiled } from './speedSurfaces';

const CHUNK = 80, DEEP = 2.4;
/** Past this the haze has swallowed whatever stands there. */
const HAZE = 760;
/** The ground beside the way: distances from the road's edge at which its height is worked out. */
const BANK = [0, 3, 7, 12, 18, 25, 33, 41, 50] as const;
/** The river of lava: how far under the road it runs, and how far it reaches to each side. */
const RIVER = { under: 5, reach: 34 } as const;
/** The cave: how far its walls stand from the road's edge, and how high its roof is. */
const CAVE = { out: 8, roof: 15, sides: 18 } as const;
/** The crater round the spire: its wall's radius, and how far under the way in the lava lies before it comes up. */
const CRATER = { radius: 150, calm: 9, rush: 16 } as const;
/** The lava that comes on through the cave: how much of it is drawn, in rows along the route. */
const TONGUE = { rows: 26, step: 4, high: 3.4 } as const;

/** Distance to the nearest edge of a tiled Voronoi pattern (0 on an edge), and the cell's own number. */
function cells(count: number, seed: number): (u: number, v: number) => readonly [edge: number, cell: number] {
  const random = rng(seed), points = Array.from({ length: count * count }, () => [random(), random()] as const);
  return (u, v) => {
    const x = u * count, y = v * count, cx = Math.floor(x), cy = Math.floor(y);
    let first = 9, second = 9, cell = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = ((cy + j + count) % count) * count + (cx + i + count) % count, d = Math.hypot(cx + i + points[k][0] - x, cy + j + points[k][1] - y);
      if (d < first) { second = first; first = d; cell = k; } else if (d < second) second = d;
    }
    return [second - first, cell];
  };
}

/** Lava: dark plates of crust afloat on a bright melt, unlit. `flow` is how fast its crust drifts, tiles a second. */
function lavaMaterial(kit: SpeedKit, name: string, texture: Texture, flow: number): StandardMaterial {
  const material = new StandardMaterial(name, kit.scene), own = texture.clone() as Texture;
  // A copy does not keep how its original repeats.
  own.wrapU = own.wrapV = Texture.WRAP_ADDRESSMODE; own.anisotropicFilteringLevel = 8;
  material.disableLighting = true; material.emissiveTexture = own; material.specularColor = Color3.Black(); material.backFaceCulling = false;
  const observer = kit.scene.onBeforeRenderObservable.add(() => { own.vOffset = (own.vOffset - flow * Math.min(.1, kit.scene.getEngine().getDeltaTime() / 1000)) % 1; });
  kit.scene.onDisposeObservable.addOnce(() => kit.scene.onBeforeRenderObservable.remove(observer));
  return material;
}

export interface VolcanoWorld { readonly obstacles: Mesh[]; update(run: SpeedRun): void }

/**
 * A dream of the volcanic lands along the route: the hot-spring town's street in the evening; pale terraces of pools; a
 * river of lava in a gorge of basalt; the cave it once ran through; the crater and the spire in it; and the grassy rim
 * over a sea of cloud. What is in the way is red, what is slid under is blue, as everywhere.
 */
export function dressVolcano(kit: SpeedKit, models: SceneryModels, bright: PBRMaterial): VolcanoWorld {
  const { scene, stage, place, box, strip, centre } = kit, scenes = stage.scenes ?? [], land = models.volcano!;
  const sceneAt = (s: number): DreamScene => [...scenes].reverse().find(([from]) => s >= from)?.[1] ?? 'spa';
  const startOf = (name: DreamScene) => scenes.find(([, scene]) => scene === name)![0];
  const paving = createMasonry(scene, 'paving'); paving.albedoColor = Color3.FromHexString('#b9a894').toLinearSpace();
  const plates = cells(9, 311), grit = tiled(64, 312), broad = tiled(5, 313), ripple = tiled(9, 314);
  const basalt = drawn(kit, 'volcano-basalt', 256, (u, v) => { const [edge, cell] = plates(u, v), tone = (.86 + hash(cell) * .22 + (grit(u * 64, v * 64) - .5) * .16) * (.55 + .45 * smooth(edge * 7)); return [132 * tone, 120 * tone, 118 * tone]; });
  const rock = drawn(kit, 'volcano-rock', 256, (u, v) => { const tone = .62 + broad(u * 5, v * 5) * .34 + (grit(u * 64, v * 64) - .5) * .2, warm = ripple(u * 9, v * 9); return [(104 + warm * 26) * tone, (84 + warm * 10) * tone, 82 * tone]; });
  const chalk = drawn(kit, 'volcano-chalk', 256, (u, v) => { const wave = .5 + .5 * Math.sin((v * 8 + ripple(u * 9, v * 9) * .8) * Math.PI * 2), tone = .84 + wave * .1 + (grit(u * 64, v * 64) - .5) * .08; return [250 * tone, 238 * tone, 218 * tone]; });
  const earth = earthMaterial(kit);
  const timber = kit.paint('volcano-timber', '#6a4630', .04), dark = kit.paint('volcano-dark', '#4a4446', .03), column = kit.paint('volcano-column', '#6b6266', .04), lime = kit.paint('volcano-lime', '#efe4cf', .1);
  const red = kit.paint('volcano-red', '#d63a2a', .35), scorched = kit.paint('volcano-scorched', '#a32c22', .22), warm = kit.paint('volcano-warm', '#7a625c', .04), hot = kit.paint('volcano-hot', '#ff5a26', 1.3), ember = kit.paint('volcano-ember', '#ffb35a', 1.6), lamp = kit.paint('volcano-lamp', '#ffd9a0', 1.1), rope = kit.paint('volcano-rope', '#e6d3a8', .08), steel = kit.paint('volcano-steel', '#c9b48a', .15);
  const pool = kit.paint('volcano-pool', '#58c4d6', .3), stone = kit.paint('volcano-stone', '#8d8784', .04);
  const crust = cells(7, 321), swirl = tiled(6, 322);
  const melt = (drawn(kit, 'volcano-melt', 256, (u, v) => {
    const [edge, cell] = crust(u, v), glow = Math.max(0, 1 - smooth(edge * 3.2) + (swirl(u * 6, v * 6) - .5) * .5), plate = .5 + hash(cell) * .5;
    return [70 * plate + 235 * glow, 16 * plate + 128 * glow * glow + 12 * glow, 10 * plate + 40 * glow * glow * glow];
  }).albedoTexture as Texture);
  // Rock still full of fire: crust with the melt showing in its cracks, redder than the lava so that it reads as a thing that hurts.
  scorched.emissiveTexture = melt; scorched.emissiveColor = new Color3(1.5, .55, .5); scorched.metadata = { alongRoute: true };
  const slow = lavaMaterial(kit, 'volcano-lava-slow', melt, .012), running = lavaMaterial(kit, 'volcano-lava-running', melt, .16), rushing = lavaMaterial(kit, 'volcano-lava-rushing', melt, .5);
  const hazed: AbstractMesh[] = [];
  const parts = new Map<number, Mesh[]>(), add = (s: number, ...meshes: Mesh[]) => { const key = Math.floor(s / CHUNK); (parts.get(key) ?? parts.set(key, []).get(key)!).push(...meshes); };
  const drum = (top: number, bottom: number, height: number, material: PBRMaterial, sides = 6) => { const mesh = CreateCylinder('volcano-drum', { diameterTop: top, diameterBottom: bottom, height, tessellation: sides }, scene); mesh.material = material; return mesh; };
  /** How much of the side-on view's clearing a place is in: 1 all along such a stretch, easing out past its ends. */
  const clearing = (s: number) => { let most = 0; for (const { from, to } of stage.sides) most = Math.max(most, 1 - smooth(Math.max(from - s, s - to, 0) / SWING)); return most; };
  /** Far enough from the route, and from the side-on cameras that look at it. */
  const clear = (x: number, z: number, room: number, s?: number) => !centre.some(p => (s === undefined || Math.abs(p.s - s) > SWING) && Math.hypot(p.x - x, p.z - z) < room + (stage.side(p.s) ? 16 : 0));
  /** Plumes of steam: `run` reaches those near it, so only those are moved. */
  const vents: { readonly s: number; readonly x: number; readonly y: number; readonly z: number; readonly tall: number; readonly wide: number }[] = [];
  const vent = (s: number, d: number, up: number, tall: number, wide: number) => { const p = stage.position(s, d, stage.at(s).y + up); vents.push({ s, ...p, tall, wide }); };

  layRoads(); layGround(); street(); terraces(); river(); const tongue = cave(), pit = crater(); rim(); launchers(); rails(); markers(); air();

  for (const [key, meshes] of parts) for (const mesh of merge(`speed-volcano-${key}`, meshes)) { mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s: key * CHUNK + CHUNK / 2, mesh }); hazed.push(mesh); }
  hideInHaze(scene, hazed, HAZE);
  const steam = createSteam();
  const obstacles = stage.obstacles.map(o => { const mesh = createObstacle(o); place(mesh, o.s, o.d, 0); kit.casters.push({ s: o.s, mesh }); return mesh; });
  return { obstacles, update(run) { tongue(run); pit(run); steam(run); } };

  /** Paving in the town, chalk on the terraces, basalt by the lava and trodden earth on the rim. */
  function layRoads(): void {
    const surface = (s: number): PBRMaterial => { const at = sceneAt(s); return at === 'spa' ? paving : at === 'terrace' ? chalk : at === 'rim' ? earth : basalt; };
    const edging = (s: number): PBRMaterial => { const at = sceneAt(s); return at === 'spa' ? timber : at === 'terrace' ? lime : at === 'rim' ? stone : steel; };
    const under = (s: number): PBRMaterial => sceneAt(s) === 'terrace' ? chalk : rock;
    for (const [index, { from: start, to, half }] of stage.roads.entries()) for (let from = start; from < to; from += CHUNK) {
      const end = Math.min(to, from + CHUNK), made: Mesh[] = [], steps: [number, number][] = [];
      for (let s = from; s < end; s += 4) steps.push([s, Math.min(end, s + 4)]);
      for (const [pick, fill] of [
        [surface, (t, a, b) => t.add(a, b, [-half, 0], [half, 0], 0, 1)],
        [edging, (t, a, b) => { for (const side of [-1, 1]) { t.add(a, b, [side * (half - .4), .16], [side * (half + .1), .16], 0, 1); t.add(a, b, [side * (half - .4), 0], [side * (half - .4), .16], -side, 0); t.add(a, b, [side * (half + .1), .16], [side * (half + .1), -.4], side, 0); } }],
        [under, (t, a, b) => { for (const side of [-1, 1]) t.add(a, b, [side * (half + .05), -.4], [side * half * .72, -DEEP], side, 0); t.add(a, b, [-half * .72, -DEEP], [half * .72, -DEEP], 0, -1); }],
      ] as readonly (readonly [(s: number) => PBRMaterial, (t: Parameters<Parameters<typeof strip>[1]>[0], a: number, b: number) => void])[]) {
        for (const material of new Set(steps.map(([a]) => pick(a)))) made.push(strip(material, t => steps.forEach(([a, b]) => { if (pick(a) === material) fill(t, a, b); })));
      }
      for (const edge of [start, to]) if (edge >= from && edge <= end) made.push(place(box(half * 1.9, DEEP - .1, .5, under(edge) === chalk ? lime : dark), edge + (edge === start ? .27 : -.27), 0, -DEEP / 2 - .06));
      for (const mesh of merge(`speed-path-${index}-${from}`, made)) { mesh.freezeWorldMatrix(); kit.receivers.push(mesh); kit.casters.push({ s: (from + end) / 2, mesh }); hazed.push(mesh); }
    }
  }

  /** Where there is ground beside the way: not by the lava, nor yet over the crater on the way out of it. */
  function grounded(s: number): boolean { const at = sceneAt(s); return at === 'spa' || at === 'terrace' || at === 'rim' && s > startOf('rim') + 85; }
  /** How high the ground stands over the route, `out` metres from the road's edge. */
  function bankHeight(s: number, side: number, out: number): number {
    const at = sceneAt(s), open = clearing(s), roll = Math.sin(s * .05 + side * 2) * Math.cos(out * .12 + s * .02) * 1.5 * smooth(out / 16);
    // The town's street is level to its houses' doors; the rim falls away on both sides.
    const lie = at === 'rim' ? -out * .22 + roll : smooth((out - 14) / 20) * 7 + roll * .5;
    // Side-on, the terraces climb behind the knight and drop away under the camera.
    const seen = side < 0 ? (out < 22 ? out * .1 : 2.2 + (out - 22) * .42) : -2.6 - Math.min(9, out * .55) - (stage.roadAt(s) ? 0 : 7);
    const ends = Math.min(...[4, 9, 15, 22].filter(d => !grounded(s - d) || !grounded(s + d)), 26) - 4;
    return -.12 + lie * (1 - open) + seen * open - 30 * smooth((out - 36) / 14) - 24 * (1 - smooth(ends / 22)) * smooth(out / 9);
  }
  function layGround(): void {
    const soil = new StandardMaterial('volcano-soil', scene); soil.diffuseColor = Color3.White(); soil.emissiveColor = new Color3(.16, .13, .13); soil.specularColor = Color3.Black(); soil.backFaceCulling = false;
    for (let from = 0; from < stage.length; from += CHUNK) for (const side of [-1, 1]) {
      const positions: number[] = [], colors: number[] = [], indices: number[] = [], rows: number[] = [];
      for (let s = from; s <= Math.min(stage.length, from + CHUNK); s += 5) {
        if (!grounded(s)) { rows.push(-1); continue; }
        rows.push(positions.length / 3);
        const at = stage.at(s), half = stage.laneHalf(s) + .1, kind = sceneAt(s);
        for (const [k, out] of [0, ...BANK].entries()) {
          const p = stage.position(s, side * (half + out), at.y + (k === 0 ? -14 : bankHeight(s, side, out))), patch = (Math.sin(p.x * .13) * Math.cos(p.z * .11) + 1) / 2, down = k === 0 || out > 34 ? 1 : 0;
          const top = kind === 'terrace' ? [.93, .88, .79] : kind === 'rim' ? [.66 + patch * .12, .53 + patch * .1, .3] : [.5 + patch * .07, .43 + patch * .07, .37];
          positions.push(p.x, Math.max(p.y, SPEED_SEA_Y - 4), p.z); colors.push(...top.map((v, i) => v + ([.36, .29, .28][i] - v) * down * (kind === 'terrace' ? .4 : 1)), 1);
        }
      }
      const wide = BANK.length + 1;
      rows.slice(1).forEach((row, i) => { const last = rows[i]; if (row < 0 || last < 0) return; for (let k = 0; k + 1 < wide; k++) indices.push(last + k, last + k + 1, row + k, last + k + 1, row + k + 1, row + k); });
      if (indices.length) sheet(`speed-bank-${from}-${side}`, positions, indices, soil, { colors, up: true });
    }
  }
  /** A static mesh from raw points, lit from above whichever way its faces wound. */
  function sheet(name: string, positions: number[], indices: number[], material: PBRMaterial | StandardMaterial, { colors, uvs, up }: { colors?: number[]; uvs?: number[]; up?: boolean }): Mesh {
    const normals: number[] = []; VertexData.ComputeNormals(positions, indices, normals);
    let sum = 0; for (let i = 1; i < normals.length; i += 3) sum += normals[i];
    if (up !== undefined && sum > 0 !== up) for (let i = 0; i < normals.length; i++) normals[i] *= -1;
    const mesh = new Mesh(name, scene), data = new VertexData(); Object.assign(data, { positions, normals, indices }, colors && { colors }, uvs && { uvs }); data.applyToMesh(mesh);
    mesh.material = material; mesh.isPickable = false; mesh.freezeWorldMatrix(); kit.receivers.push(mesh); hazed.push(mesh);
    return mesh;
  }
  /** A paper lantern on a post, or hung if `post` is nothing. */
  function lantern(s: number, d: number, up: number, post: number): void {
    if (post) add(s, place(box(.22, post, .22, timber), s, d, up + post / 2), place(box(1, .12, .12, timber), s, d, up + post));
    add(s, place(drum(.62, .62, .85, lamp, 10), s, d, up + post - .55), place(drum(.4, .5, .14, timber, 10), s, d, up + post - .08), place(drum(.5, .4, .1, timber, 10), s, d, up + post - 1.02));
  }

  /** The town's street: timber houses shoulder to shoulder, lanterns before them, and steam from the gutters. */
  function street(): void {
    const from = 20, to = startOf('terrace') - 30, house = land['timber-house'];
    for (const side of [-1, 1]) for (let s = from + (side > 0 ? 6 : 0), i = 0; s < to; i++) {
      const tall = 8.5 + hash(i + side) * 3, wide = house.width * tall;
      if (stage.roadAt(s) && stage.roadAt(s + wide)) {
        const at = s + wide / 2, out = 5.4 + house.depth * tall / 2 + hash(i * 1.7) * 1.2, d = side * (stage.laneHalf(at) + out), p = stage.position(at, d, stage.at(at).y + bankHeight(at, side, out) - .3);
        hazed.push(house.place(p.x, p.y, p.z, tall, stage.at(at).heading + side * Math.PI / 2));
        if (i % 2 === 0) lantern(s, side * (stage.laneHalf(s) + 1.6), -.2, 3.4);
        if (i % 3 === 1) vent(s, side * (stage.laneHalf(s) + 3), 0, 5, 1);
        // A second row behind, up the slope.
        const back = stage.position(at + 7, side * (stage.laneHalf(at) + 30), stage.at(at).y + bankHeight(at, side, 30) - .4); if (clear(back.x, back.z, 20, at)) hazed.push(house.place(back.x, back.y, back.z, tall * 1.15, stage.at(at).heading + side * Math.PI / 2 + hash(i) - .5));
      }
      s += wide + 1 + hash(i * 2.3) * 5;
    }
    // Strings of lanterns across the way, and the great bathhouse at the street's head.
    for (let s = 70; s < to; s += 62) if (stage.roadAt(s) && !stage.gates.some(g => Math.abs(g.s - s) < 14)) {
      const half = stage.laneHalf(s) + 1.6;
      for (const side of [-1, 1]) add(s, place(box(.24, 6.4, .24, timber), s, side * half, 3.1));
      for (let k = 0; k < 7; k++) { const x = (k - 3) / 3 * (half - .6), sag = 6.1 - (1 - (x / half) ** 2) * .8; add(s, place(box(half / 3, .05, .05, rope), s, x, sag + .1), place(drum(.5, .5, .7, k % 2 ? lamp : lime, 9), s, x, sag - .35)); }
    }
    const at = stage.checkpoints.find(c => c.label === '大浴場前')!.s + 46, bath = land.bathhouse, tall = 17, p = stage.position(at, -(stage.laneHalf(at) + 34), stage.at(at).y + 5);
    hazed.push(bath.place(p.x, p.y, p.z, tall, stage.at(at).heading - Math.PI / 2)); for (const d of [-4, 4]) vent(at + d, -(stage.laneHalf(at) + 30), 16, 14, 3);
  }

  /** Pools of blue water in pale basins, stepping up behind the way, with steam off them. */
  function terraces(): void {
    const from = startOf('terrace') - 10, to = startOf('river') + 10;
    const basin = (s: number, d: number, up: number, r: number, spill: boolean) => {
      const p = stage.position(s, d, 0); if (!clear(p.x, p.z, 4, s)) return;
      const lip = CreateTorus('volcano-lip', { diameter: r * 2 - .35, thickness: .5, tessellation: 16 }, scene); lip.material = lime;
      add(s, place(drum(r * 2, r * 1.5, 3, lime, 16), s, d, up - 1.5), place(drum(r * 2 - .8, r * 2 - .8, .1, pool, 16), s, d, up + .03), place(lip, s, d, up + .02));
      // Water runs over its lip on the side the camera sees.
      if (spill) for (let k = -1; k <= 1; k++) if (hash(s + d + k) > .3) add(s, place(box(.12, 2.2 + hash(s + k), .5 + hash(d + k) * r * .4, pool), s + k * r * .42, d + r * Math.sqrt(1 - (k * .42) ** 2) + .02, up - 1.1));
    };
    for (let s = from, i = 0; s < to; s += 6.5, i++) {
      for (const [row, out] of [4.5, 11, 17.5, 26, 35].entries()) {
        const at = s + hash(i * 1.3 + row) * 5, r = 2.6 + hash(i * 2.1 + row) * 2.4, up = bankHeight(at, -1, out) + .35 + row * .12;
        if (clearing(at) < .5 || !grounded(at)) continue;
        basin(at, -(stage.laneHalf(at) + out), up, r, row > 2);
        if ((i + row) % 5 === 0) vent(at, -(stage.laneHalf(at) + out), up, 6, 1.6);
      }
      // Before the way, below it: the camera looks down into these.
      for (const [row, out] of [2.8, 7, 11.2].entries()) { const at = s + hash(i * 1.9 + row) * 5; if (clearing(at) > .98 && stage.roadAt(at) && grounded(at)) basin(at, stage.laneHalf(at) + out, bankHeight(at, 1, out) + .5, 1.7 + hash(i * 2.9 + row) * 1.6, false); }
    }
    // Open water at the bottom of the gaps.
    for (const [n, road] of stage.roads.entries()) { const next = stage.roads[n + 1]; if (next && sceneAt(road.to) === 'terrace') for (let s = road.to - 1; s < next.from + 1; s += 3) add(s, place(box(12, .2, 3.2, pool), s, 0, -8)); }
  }

  /** A clump of basalt columns of uneven height, their feet at the origin. */
  function columns(seed: number, across: number, tall: number): Mesh[] {
    const made: Mesh[] = [], size = across / 3;
    const kinds = [column, dark, warm];
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) {
      if (q + r === 2 || q + r === -2) continue;
      const k = hash(seed + q * 3.1 + r * 7.7), high = tall * (.62 + k * .38), one = drum(size * 1.08, size * 1.14, high, kinds[Math.floor(k * 97) % 3], 6);
      one.position.set((q + r / 2) * size, high / 2, r * size * .87); made.push(one);
    }
    return made;
  }
  /** Stands a clump of columns in the world, turned about, as part of the stretch at `s`. */
  function stand(s: number, x: number, y: number, z: number, seed: number, across: number, tall: number): void {
    const yaw = hash(seed + .5) * 6;
    for (const mesh of columns(seed, across, tall)) { const { x: a, z: b } = mesh.position; mesh.position.set(x + a * Math.cos(yaw) + b * Math.sin(yaw), y + mesh.position.y, z - a * Math.sin(yaw) + b * Math.cos(yaw)); mesh.rotation.y = yaw; add(s, mesh); }
  }

  /** The river of lava, following the way down its gorge, with a wall of basalt on both sides. */
  function river(): void {
    const from = startOf('river') + 46, to = startOf('crater');
    for (let start = from; start < to; start += CHUNK) {
      const end = Math.min(to, start + CHUNK), inside = sceneAt(start) === 'cave', reach = inside ? 6.5 : RIVER.reach, positions: number[] = [], uvs: number[] = [], indices: number[] = [];
      let row = 0;
      for (let s = start; s <= end; s += 5, row++) for (let k = 0; k <= 4; k++) {
        const d = (k / 2 - 1) * (stage.laneHalf(s) + reach), p = stage.position(s, d, stage.at(s).y - (inside ? 3.2 : RIVER.under));
        positions.push(p.x, p.y, p.z); uvs.push(d / 15, s / 15);
        if (row && k) { const a = row * 5 + k; indices.push(a, a - 1, a - 5, a - 1, a - 6, a - 5); }
      }
      sheet(`speed-river-${start}`, positions, indices, running, { uvs, up: true });
      if (inside) continue;
      for (let s = start; s < end; s += 9) for (const side of [-1, 1]) for (const [row2, out] of [RIVER.reach + 1, RIVER.reach + 11].entries()) {
        const seed = s * 1.3 + side * 5 + row2 * 11, p = stage.position(s, side * (stage.laneHalf(s) + out + hash(seed) * 4), stage.at(s).y - RIVER.under - 8), tall = 14 + row2 * 9 + hash(seed + .2) * 16;
        if (clear(p.x, p.z, 16, s)) stand(s, p.x, p.y, p.z, seed, 9 + hash(seed + .7) * 4, tall + 6);
      }
      for (let s = start + 6, i = 0; s < end; s += 17, i++) { const side = i % 2 ? 1 : -1, seed = s * 2.1, p = stage.position(s, side * (stage.laneHalf(s) + 7 + hash(seed) * 18), stage.at(s).y - RIVER.under - 2); if (clear(p.x, p.z, 8, s)) stand(s, p.x, p.y, p.z, seed, 3 + hash(seed + .3) * 4, 3 + hash(seed + .6) * 4); }
    }
    // Under the way, stout legs of basalt out of the lava.
    for (let s = from + 14; s < startOf('cave'); s += 24) if (stage.roadAt(s)) stand(s, stage.at(s).x, stage.at(s).y - RIVER.under - 3, stage.at(s).z, s, stage.laneHalf(s) * 1.3, RIVER.under + 3 - DEEP + .4);
  }

  /** The cave's walls and roof, open to the sky for a stretch, and the lava that comes on through it. */
  function cave(): (run: SpeedRun) => void {
    const from = startOf('cave') + 14, to = startOf('crater') - 8, light = stage.checkpoints.find(c => c.label === '洞中天光')!.s, wide = CAVE.sides + 1;
    for (let start = from; start < to; start += CHUNK) {
      const end = Math.min(to, start + CHUNK), positions: number[] = [], uvs: number[] = [], indices: number[] = []; let row = 0;
      for (let s = start; ; s = Math.min(end, s + 4), row++) {
        const reach = stage.laneHalf(s) + CAVE.out, at = stage.at(s);
        for (let k = 0; k < wide; k++) {
          // From the lava on one side, over, and down to the lava on the other.
          const a = -.28 + k / CAVE.sides * (Math.PI + .56), rough = 1 + (hash(Math.round(s / 4) * 3.7 + k * 9.1) - .5) * .22, p = stage.position(s, -Math.cos(a) * reach * rough, at.y + Math.sin(a) * CAVE.roof * rough - (Math.sin(a) < 0 ? 0 : 0));
          positions.push(p.x, p.y, p.z); uvs.push(k * 2.3 / 6, s / 9);
          const skylight = s > light + 14 && s < light + 66 && k > CAVE.sides * .33 && k <= CAVE.sides * .67 + 1;
          if (row && k && !skylight) { const i = row * wide + k; indices.push(i, i - 1, i - wide, i - 1, i - wide - 1, i - wide); }
        }
        if (s >= end) break;
      }
      const mesh = sheet(`speed-cave-${start}`, positions, indices, caveRock(), { uvs });
      // Lit from inside: the walls face the way.
      const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!, mid = Math.floor(row / 2) * wide + Math.floor(CAVE.sides / 2);
      if (normals[mid * 3 + 1] > 0) { for (let i = 0; i < normals.length; i++) normals[i] *= -1; mesh.setVerticesData(VertexBuffer.NormalKind, normals); }
    }
    // The mouths, framed in columns; teeth of rock from the roof; and glowing crystals along the walls.
    for (const s of [from, to]) for (const side of [-1, 1]) for (let k = 0; k < 3; k++) { const p = stage.position(s, side * (stage.laneHalf(s) + CAVE.out + 1 + k * 5), stage.at(s).y - 8); stand(s, p.x, p.y, p.z, s + k * 3 + side, 8, 24 - k * 4); }
    for (let s = from + 10, i = 0; s < to - 6; s += 8, i++) {
      if (s > light + 8 && s < light + 72) continue;
      const side = i % 2 ? 1 : -1, d = side * (1 + hash(i) * 9), long = 1.6 + hash(i + .4) * 2.6; add(s, place(drum(1.1 + hash(i) * .8, .1, long, dark, 6), s, d, CAVE.roof * Math.sqrt(Math.max(.1, 1 - (d / (stage.laneHalf(s) + CAVE.out)) ** 2)) * .97 - long / 2));
      if (i % 2 === 0) for (let k = 0; k < 4; k++) { const shard = drum(0, .5, 1.4 + hash(i + k) * 1.8, ember, 5); shard.rotation.z = side * (.4 + hash(i + k * 2) * .7); shard.bakeCurrentTransformIntoVertices(); add(s, place(shard, s + k * .8, side * (stage.laneHalf(s) + CAVE.out - 1.6), .6 + hash(i * 3 + k) * 3)); }
    }
    const tongue = new Mesh('speed-tongue', scene), across = 7, positions = new Float32Array(TONGUE.rows * across * 3), uvs = new Float32Array(TONGUE.rows * across * 2), indices: number[] = [];
    for (let row = 0; row < TONGUE.rows; row++) for (let k = 0; k < across; k++) if (row && k) { const a = row * across + k; indices.push(a, a - 1, a - across, a - 1, a - across - 1, a - across); }
    const data = new VertexData(); data.positions = positions; data.uvs = uvs; data.normals = new Float32Array(positions.length); data.indices = indices; data.applyToMesh(tongue, true);
    tongue.material = rushing; tongue.isPickable = false; tongue.alwaysSelectAsActiveMesh = true; tongue.setEnabled(false);
    return run => {
      const on = run.lava?.surge === 0; tongue.setEnabled(on); if (!on) return;
      const { front } = run.lava!;
      for (let row = 0; row < TONGUE.rows; row++) {
        // It bulges at its head, where it folds over itself, and lies level behind.
        const s = Math.max(1, front - row * TONGUE.step), at = stage.at(s), reach = stage.laneHalf(s) + CAVE.out - .6, back = row / 3, high = row === 0 ? -1.4 : TONGUE.high * (smooth(back) - .3 * smooth((back - 1) / 3)) + Math.sin(run.clock * 5 + row) * .25;
        for (let k = 0; k < across; k++) { const t = k / (across - 1) * 2 - 1, p = stage.position(s - t * t * 5, t * reach, at.y + high - (row < 2 ? t * t : 0)), i = row * across + k; positions.set([p.x, p.y, p.z], i * 3); uvs.set([t * reach / 13, s / 13], i * 2); }
      }
      tongue.updateVerticesData(VertexBuffer.PositionKind, positions); tongue.updateVerticesData(VertexBuffer.UVKind, uvs);
    };
  }
  /** The rock of the cave, lit a little from below by the lava it runs over. */
  function caveRock(): PBRMaterial {
    const known = scene.getMaterialByName('volcano-cave') as PBRMaterial | null; if (known) return known;
    const material = rock.clone('volcano-cave')!; material.metadata = { alongRoute: true }; material.emissiveColor = new Color3(.2, .07, .045); material.backFaceCulling = false; material.twoSidedLighting = false;
    return material;
  }

  /** The crater: a broken ring of basalt, a lake of lava in it, and the spire the way goes up round, molten between its columns. */
  function crater(): (run: SpeedRun) => void {
    const tower = circledTower(stage)!, [from, to] = stage.circled!, top = stage.at(to).y, foot = stage.at(from).y - 34, deep = startOf('crater'), calm = stage.at(deep).y - CRATER.calm;
    const core = drum(tower.half * 1.62, tower.half * 1.7, top - foot + 8, hot, 30); core.position.set(tower.x, (top + 8 + foot) / 2, tower.z); core.isPickable = false; core.freezeWorldMatrix(); hazed.push(core);
    const count = Math.round(Math.PI * 2 * (tower.half - 1.6) / 3.1);
    for (let k = 0; k < count; k++) {
      const a = k / count * Math.PI * 2, high = top - foot + 6 + hash(k * 2.7) * 14, one = drum(3.05, 3.3, high, k % 3 ? column : dark, 6); one.position.set(tower.x + Math.sin(a) * (tower.half - 1.6), foot + high / 2, tower.z + Math.cos(a) * (tower.half - 1.6)); one.rotation.y = a; add(from + 60, one);
    }
    for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 3 + k % 3 * 4, high = 22 + hash(k) * 16, one = drum(4, 5.4, high, dark, 6); one.position.set(tower.x + Math.sin(a) * r, top + high / 2 - 2, tower.z + Math.cos(a) * r); add(from + 60, one); }
    // Brackets of basalt that carry the way out from the spire.
    for (let s = from; s < to; s += 6) if (stage.roadAt(s)) { const reach = tower.radius - tower.half + 1, bracket = drum(reach * 1.9, reach * .9, 2.2 + hash(s) * 1.6, dark, 6); add(s, place(bracket, s, -(stage.laneHalf(s) + reach * .3), -DEEP - .6)); }
    for (let k = 0; k < 74; k++) for (let row = 0; row < 2; row++) {
      const a = (k + row * .5) / 74 * Math.PI * 2, r = CRATER.radius + row * 12 + hash(k + row * 90) * 7, x = tower.x + Math.sin(a) * r, z = tower.z + Math.cos(a) * r;
      if (clear(x, z, 24)) stand(from + 100, x, calm - 12, z, k * 1.9 + row * 40, 15, 52 + row * 22 + hash(k * 3.3) * 26);
    }
    const lake = CreateDisc('speed-lake', { radius: CRATER.radius + 8, tessellation: 48 }, scene), at = lake.getVerticesData(VertexBuffer.PositionKind)!, uvs: number[] = [];
    for (let i = 0; i < at.length; i += 3) uvs.push(at[i] / 17, at[i + 1] / 17);
    lake.setVerticesData(VertexBuffer.UVKind, uvs); lake.material = slow; lake.rotation.x = Math.PI / 2; lake.isPickable = false; lake.position.set(tower.x, calm, tower.z); hazed.push(lake);
    return run => {
      // Up with the lava on the way; back down once a new try starts below, or short of the crater.
      const chased = run.lava?.surge === 1 ? stage.at(run.lava.front).y - 1.4 : run.s > to ? lake.position.y : calm, dt = Math.min(.1, scene.getEngine().getDeltaTime() / 1000), gap = chased - lake.position.y;
      lake.position.y += Math.sign(gap) * Math.min(Math.abs(gap), CRATER.rush * dt);
    };
  }

  /** The rim: silver grass in the evening wind, boulders, a sea of cloud below, and the open-air bath at the end. */
  function rim(): void {
    const from = startOf('rim') + 34, places = (seed: number, every: number, near: number, far: number, scale: () => number): Place[] => {
      const random = rng(seed), out: Place[] = [];
      for (let s = from + random() * every; s < stage.length; s += every * (.5 + random())) { const side = random() < .5 ? -1 : 1, d = near + random() * (far - near), p = stage.position(s, side * (stage.laneHalf(s) + d), stage.at(s).y + bankHeight(s, side, d)); if (grounded(s + 6) && grounded(s - 6)) out.push([p.x, p.y, p.z, random() * 6.3, scale(), Math.floor(s / STRETCH)]); }
      return out;
    }, random = rng(71);
    const blades = grassMaterial(scene).clone('volcano-silver-grass'); applyWind(blades, .43, .12);
    // Straw at the foot, silver plumes at the tip.
    const tuft = grassMesh(scene, blades), at = tuft.getVerticesData(VertexBuffer.PositionKind)!, colors = tuft.getVerticesData(VertexBuffer.ColorKind)!;
    for (let i = 0; i < at.length / 3; i++) { const up = Math.min(1, at[i * 3 + 1] / .36); colors[i * 4] = .5 + up * .5; colors[i * 4 + 1] = .4 + up * .5; colors[i * 4 + 2] = .22 + up * .58; }
    tuft.setVerticesData(VertexBuffer.ColorKind, colors);
    scatter(kit, tuft, places(61, .1, .3, 24, () => 2.6 + random() * 2.6), false);
    scatter(kit, rockMesh(scene), places(62, 13, 3, 26, () => .8 + random() * 1.8), true);
    const cloud = CreateIcoSphere('speed-cloud-sea', { radius: 1, subdivisions: 3 }, scene), white = new StandardMaterial('volcano-cloud', scene); white.diffuseColor = new Color3(1, .93, .9); white.emissiveColor = new Color3(.6, .5, .5); white.specularColor = Color3.Black(); cloud.material = white; cloud.scaling.y = .3; cloud.bakeCurrentTransformIntoVertices();
    const puffs: Place[] = [], crater = centre.filter(p => sceneAt(p.s) === 'crater');
    for (let s = from, i = 0; s < stage.length + 60; s += 9, i++) for (const side of [-1, 1]) { const out = 62 + hash(i * 1.7 + side) * 190, p = stage.position(s, side * out, 0); if (clear(p.x, p.z, 58) && s > from + 90 && crater.every(q => Math.hypot(p.x - q.x, p.z - q.z) > 130)) puffs.push([p.x, stage.at(s).y - 27 - hash(i + side * 3) * 8, p.z, hash(i) * 6, 22 + hash(i * 2.3 + side) * 26, Math.floor(s / STRETCH)]); }
    scatter(kit, cloud, puffs, false);

    const end = stage.at(stage.length), hx = Math.sin(end.heading), hz = Math.cos(end.heading), spot = (ahead: number, right: number) => ({ x: end.x + hx * ahead - hz * right, z: end.z + hz * ahead + hx * right }), last = stage.length - 1;
    const put = (mesh: Mesh, ahead: number, right: number, up: number) => { const p = spot(ahead, right); mesh.position.set(p.x, end.y + up, p.z); add(last, mesh); return mesh; };
    put(drum(74, 46, 12, dark, 24), 32, 0, -6.1); put(drum(72, 72, .3, stone, 24), 32, 0, -.12); put(drum(38, 38, .3, pool, 28), 30, 0, .1);
    for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2, size = 2 + hash(k) * 1.4, boulder = drum(size * .8, size * 1.2, 1.1 + hash(k + .3) * .9, k % 3 ? stone : dark, 7); boulder.rotation.y = k; put(boulder, 30 + Math.cos(a) * 19.6, Math.sin(a) * 19.6, .4); }
    const bath = spot(56, 0); hazed.push(land.bathhouse.place(bath.x, end.y, bath.z, 15, end.heading + Math.PI));
    for (const [ahead, right] of [[24, -7], [31, 5], [38, -5]] as const) { const p = spot(ahead, right); vents.push({ s: last, x: p.x, y: end.y + .4, z: p.z, tall: 8, wide: 3 }); }
    for (const right of [-9, 9]) { put(box(.24, 3.4, .24, timber), 6, right, 1.7); put(drum(.7, .7, .95, lamp, 10), 6, right, 3); }
  }

  /** Every spring is a geyser: a row of chalk cones over the whole width of the road, each with its plume. */
  function launchers(): void {
    for (const { s, half } of stage.springs) {
      const count = Math.max(1, Math.round(half * 2 / 3.4)), wide = (half * 2 - .4) / count;
      for (let i = 0; i < count; i++) {
        const d = -half + .2 + (i + .5) * wide, ring = CreateTorus('volcano-geyser', { diameter: wide * .56, thickness: .28, tessellation: 18 }, scene); ring.material = bright;
        add(s, place(drum(wide * .6, wide * .98, .55, lime, 16), s, d, .2), place(drum(wide * .5, wide * .5, .08, pool, 16), s, d, .49), place(ring, s, d, .5));
        vent(s, d, .5, 8, .9);
      }
    }
  }

  /** A mine's rails on sleepers, carried on timber trestles. */
  function rails(): void {
    for (const { from, to } of stage.rails.filter(r => r.d === 0)) {
      const set = stage.rails.filter(r => r.from === from);
      for (let a = from; a < to; a += CHUNK) {
        const b = Math.min(to, a + CHUNK), made = [strip(steel, t => { for (const { d } of set) for (let s = a; s < b; s += 3) { const e = Math.min(b, s + 3); t.add(s, e, [d - .17, 0], [d + .17, 0], 0, 1); for (const side of [-1, 1]) t.add(s, e, [d + side * .17, 0], [d + side * .17, -.34], side, 0); } })];
        for (let s = a + 1; s < b; s += 2.6) for (const { d } of set) made.push(place(box(1.9, .18, .5, timber), s, d, -.42));
        for (let s = Math.ceil((a - from - 12) / 24) * 24 + from + 12; s < b; s += 24) {
          made.push(place(box(10.6, .5, .8, timber), s, 0, -.8));
          const down = sceneAt(s) === 'river' ? RIVER.under + 2 : 26;
          for (const side of [-1, 1]) { const leg = box(.55, down, .55, timber); leg.rotation.z = side * .1; leg.bakeCurrentTransformIntoVertices(); made.push(place(leg, s, side * 4.4, -.9 - down / 2)); }
        }
        for (const mesh of merge(`speed-rails-${a}`, made)) { mesh.freezeWorldMatrix(); kit.casters.push({ s: (a + b) / 2, mesh }); hazed.push(mesh); }
      }
    }
  }

  /** Checkpoints and the goal: a timber gateway with a rope and two lanterns. Side-on, only its far post stands. */
  function markers(): void {
    for (const s of [...stage.checkpoints.slice(1).map(c => c.s), stage.goal]) {
      const half = stage.laneHalf(s) + .9, goal = s === stage.goal, tall = goal ? 8 : 6, open = stage.side(s), post = goal ? bright : timber;
      for (const side of open ? [-1] : [-1, 1]) add(s, place(drum(.7, .9, tall, post, 12), s, side * half, tall / 2), place(drum(1.2, 1.3, .5, stone, 12), s, side * half, .2));
      add(s, place(box(half * 2 + 2.6, .55, .9, post), s, 0, tall + .2), place(box(half * 2 + 3.4, .28, 1.2, dark), s, 0, tall + .6), place(box(half * 2, .4, .5, post), s, 0, tall - 1.1));
      for (let k = 0; k < 9; k++) { const x = (k - 4) / 4 * (half - .4); add(s, place(box(half / 4 + .1, .2, .24, rope), s, x, tall - 1.5 - (1 - (x / half) ** 2) * .35)); }
      for (const x of open ? [-half * .5] : [-half * .6, half * .6]) lantern(s, x, tall - 1.3, 0);
    }
    const ring = CreateTorus('dream-portal', { diameter: 10, thickness: .45, tessellation: 48 }, scene); ring.material = lamp; ring.rotation.x = Math.PI / 2; ring.bakeCurrentTransformIntoVertices(); add(1, place(ring, 1, 0, 4.6));
  }

  /** Under everything, lava to the horizon; and embers rising over it. */
  function air(): void {
    const middle = stage.at(stage.length / 2), sea = CreateDisc('speed-lava-sea', { radius: 3000, tessellation: 48 }, scene), at = sea.getVerticesData(VertexBuffer.PositionKind)!, uvs: number[] = [];
    for (let i = 0; i < at.length; i += 3) uvs.push(at[i] / 40, at[i + 1] / 40);
    sea.setVerticesData(VertexBuffer.UVKind, uvs); sea.material = slow; sea.rotation.x = Math.PI / 2; sea.position.set(middle.x, SPEED_SEA_Y, middle.z); sea.isPickable = false; sea.freezeWorldMatrix();
    for (let n = 0; n < 3; n++) {
      const spark = CreateIcoSphere(`speed-ember-${n}`, { radius: .09, subdivisions: 1 }, scene), places: Place[] = []; spark.material = ember;
      for (let s = startOf('river') + n * 2; s < startOf('rim'); s += 4) { const p = stage.position(s, (hash(s) - .5) * 34, stage.at(s).y - 3 + hash(s + .5) * 10); places.push([p.x, p.y, p.z, 0, .6 + hash(s + .2) * 1.2, Math.floor(s / STRETCH)]); }
      const before = new Set(scene.meshes); scatter(kit, spark, places, false);
      const drift = scene.meshes.filter(mesh => !before.has(mesh)); let clock = n * 2;
      for (const mesh of drift) mesh.unfreezeWorldMatrix();
      scene.onBeforeRenderObservable.add(() => { clock += scene.getEngine().getDeltaTime() / 1000; const t = (clock * .22 + n / 3) % 1; for (const mesh of drift) { mesh.position.set(Math.sin(clock * .9 + n) * .9, t * 9 - 4, Math.cos(clock * .7) * .8); mesh.visibility = Math.min(1, 4 * Math.min(t, 1 - t)); } });
    }
  }

  /** Puffs for the plumes near the knight: they rise, swell and thin away. */
  function createSteam(): (run: SpeedRun) => void {
    const PUFFS = 9, NEAR = 16, count = PUFFS * NEAR, puff = CreatePlane('speed-steam', { size: 2.2 }, scene), white = new StandardMaterial('volcano-steam', scene), matrices = new Float32Array(count * 16);
    const soft = new DynamicTexture('volcano-steam', { width: 64, height: 64 }, scene, true), c = soft.getContext(), fade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,.75)'); fade.addColorStop(.5, 'rgba(255,255,255,.3)'); fade.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = fade; c.fillRect(0, 0, 64, 64); soft.hasAlpha = true; soft.update();
    white.opacityTexture = soft; white.disableLighting = true; white.emissiveColor = new Color3(1, .96, .93); white.alpha = .55; white.disableDepthWrite = true; white.backFaceCulling = false;
    puff.material = white; puff.isPickable = false; puff.alwaysSelectAsActiveMesh = true; puff.thinInstanceSetBuffer('matrix', matrices, 16, false);
    vents.sort((a, b) => a.s - b.s);
    return run => {
      matrices.fill(0);
      // Each puff faces the camera.
      const eye = scene.activeCamera!.getWorldMatrix().m;
      let i = 0;
      for (const v of vents) {
        if (v.s < run.s - 25 || i >= count) continue; if (v.s > run.s + 150) break;
        for (let k = 0; k < PUFFS; k++, i++) {
          const t = (run.clock * .55 + k / PUFFS + hash(v.s)) % 1, size = v.wide * (.7 + t * 2) * Math.min(1, 5 * (1 - t)), sway = t * v.wide * .8;
          for (let n = 0; n < 11; n++) if (n % 4 < 3) matrices[i * 16 + n] = eye[n] * size;
          matrices[i * 16 + 15] = 1;
          matrices[i * 16 + 12] = v.x + Math.sin(k * 2.4 + run.clock) * sway; matrices[i * 16 + 13] = v.y + t * v.tall; matrices[i * 16 + 14] = v.z + Math.cos(k * 2.4 + run.clock * .8) * sway;
        }
      }
      puff.thinInstanceBufferUpdated('matrix');
    };
  }

  /** Red-hot columns and shards, red-lacquered fences, and blue shop curtains to slide under. */
  function createObstacle(o: Obstacle): Mesh {
    const holder = propObstacle(kit, `speed-${o.kind}`, o.s, []), made: Mesh[] = [], put = (mesh: Mesh, x: number, y: number, z = 0) => { mesh.position.set(x, y, z); made.push(mesh); return mesh; };
    if (o.kind === 'pillar') {
      // Broken spires of scorched rock, leaning apart, with the heat showing between them and at their tips.
      for (let k = 0; k < 7; k++) {
        const a = k * 1.047 + o.s, out = k ? o.half * .56 : 0, tall = k ? o.hi * (.42 + hash(k * 3 + o.s) * .4) : o.hi + 1, wide = o.half * (k ? .8 : 1.05), lean = k ? .16 : 0;
        for (const [top, bottom, from, to, material] of [[.5, 1, 0, .9, scorched], [.06, .5, .9, 1, hot]] as const) {
          const part = drum(wide * top, wide * bottom, tall * (to - from), material, k % 2 ? 5 : 6); part.rotation.y = a; part.position.y = tall * (from + to) / 2; part.bakeCurrentTransformIntoVertices();
          part.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean); part.bakeCurrentTransformIntoVertices(); put(part, Math.sin(a) * out, 0, Math.cos(a) * out);
        }
      }
      put(drum(o.half * 1.5, o.half * 1.9, .5, hot, 9), 0, .25); put(drum(o.half * 2, o.half * 2.3, .22, dark, 9), 0, .1);
    } else if (o.kind === 'spike') {
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + o.s, lean = k ? .42 : 0, tall = k ? .75 + hash(k + o.s) * .35 : o.hi + .25, shard = drum(0, .5, tall, k % 2 ? hot : red, 5); shard.position.y = tall / 2; shard.bakeCurrentTransformIntoVertices(); shard.rotation.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean); shard.bakeCurrentTransformIntoVertices(); put(shard, k ? Math.sin(a) * .4 : 0, 0, k ? Math.cos(a) * .4 : 0); }
    } else if (o.kind === 'low') {
      const wide = o.half * 2 - .5, count = Math.round(wide / 1.5);
      for (let k = 0; k <= count; k++) { const x = (k / count - .5) * wide; put(box(.2, o.hi + .1, .2, red), x, (o.hi + .1) / 2); put(box(.27, .1, .27, bright), x, o.hi + .12); }
      for (const y of [.32, .82]) put(box(wide, .13, .12, red), 0, y);
      for (let k = 0; k < count; k++) { const brace = box(1.55, .08, .07, red); brace.rotation.z = k % 2 ? .32 : -.32; brace.bakeCurrentTransformIntoVertices(); put(brace, (k + .5) / count * wide - wide / 2, .57, .04); }
    } else {
      const wide = o.half * 2 - .3; put(box(wide + 1.6, .26, .26, timber), 0, o.hi + .1);
      for (const side of [-1, 1]) put(box(.3, o.hi + .5, .3, timber), side * (o.half + .15), (o.hi + .5) / 2);
      const tall = o.hi - o.lo - .05, count = Math.round(wide / 1.7), cloth = curtain();
      for (let k = 0; k < count; k++) { const panel = CreatePlane('volcano-curtain', { width: wide / count - .08, height: tall, sideOrientation: Mesh.DOUBLESIDE }, scene); panel.material = cloth; panel.position.set((k + .5) / count * wide - wide / 2, o.lo + .05 + tall / 2, (k % 2 ? 1 : -1) * .06); panel.isPickable = false; panel.parent = holder; kit.casters.push({ s: o.s, mesh: panel }); }
    }
    for (const mesh of merge(`speed-${o.kind}-${o.s}`, made)) { mesh.parent = holder; kit.casters.push({ s: o.s, mesh }); }
    return holder;
  }
  /** A bathhouse's blue shop curtain, with the hot-spring mark: a basin and three wisps of steam. */
  function curtain(): StandardMaterial {
    const known = scene.getMaterialByName('volcano-curtain') as StandardMaterial | null; if (known) return known;
    const material = new StandardMaterial('volcano-curtain', scene), picture = new DynamicTexture('volcano-curtain', { width: 128, height: 160 }, scene, true), c = picture.getContext() as CanvasRenderingContext2D;
    c.fillStyle = '#3a70ee'; c.fillRect(0, 0, 128, 160); c.fillStyle = '#2d5fd8'; c.fillRect(0, 0, 128, 16); c.strokeStyle = '#f4f8ff'; c.lineCap = 'round'; c.lineWidth = 8;
    c.beginPath(); c.arc(64, 92, 34, .15 * Math.PI, .85 * Math.PI); c.stroke();
    for (const x of [46, 64, 82]) { c.beginPath(); c.moveTo(x, 104); c.bezierCurveTo(x - 12, 88, x + 12, 74, x, 56); c.stroke(); }
    picture.update();
    material.diffuseTexture = picture; material.emissiveTexture = picture; material.emissiveColor = Color3.Black(); picture.level = 1.05; material.specularColor = Color3.Black(); material.backFaceCulling = false;
    return material;
  }
}
