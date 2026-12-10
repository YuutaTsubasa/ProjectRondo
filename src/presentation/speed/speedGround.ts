import type { SpeedStage } from '../../domain/speed/speedStage';

/** What the ground is like at a point, written into one reused object. */
export interface GroundSample {
  height: number;
  /** Metres beyond the edge of the road or gap nearest this point; Infinity when no part of the route is near. */
  edge: number;
  /** Whether the nearest part of the route is road rather than a gap, a crossing or rails. */
  road: boolean;
  /** How far towards the open sea this point lies, from 0 on land to 1 well out. */
  sea: number;
}

export interface SpeedGround {
  /** Fills `out` for the world point (x, z) and returns it. */
  sample(x: number, z: number, out: GroundSample): GroundSample;
  height(x: number, z: number): number;
}

/** How far below the road's surface the ground lies under it: a meadow path is laid on it, a boardwalk stands above sand. */
export const GROUND_UNDER_ROAD = { meadow: .35, coast: 1.2 } as const;
/** Far enough below any gap that a fall into it is a fall. */
const CHASM = 40, SEABED = -24;
const STEP = 2, CELL = 24, REACH = 2;
const smooth = (a: number, b: number, t: number) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

/**
 * The land the outdoor courses run over. Along the route the ground lies just under the road, and falls away
 * into a ravine under every gap, crossing and rail; beside it the ground blends into rolling country that keeps
 * to about the route's own height. On the coast the sea lies to the right of the route, and the land rises to
 * the left. Round the white city's island, wherever that stands, it is always sea.
 */
export function createSpeedGround(stage: SpeedStage, city?: { readonly x: number; readonly z: number }): SpeedGround {
  const coast = stage.theme === 'coast', under = coast ? GROUND_UNDER_ROAD.coast : GROUND_UNDER_ROAD.meadow, blend = coast ? 22 : 28;
  const count = Math.floor(stage.length / STEP) + 1, sx = new Float64Array(count), sz = new Float64Array(count), sy = new Float64Array(count);
  const half = new Float64Array(count), solid = new Uint8Array(count), cells = new Map<number, number[]>();
  const key = (i: number, j: number) => i * 65536 + j;
  for (let k = 0; k < count; k++) {
    const s = k * STEP, p = stage.at(s);
    sx[k] = p.x; sz[k] = p.z; sy[k] = p.y; half[k] = stage.laneHalf(s); solid[k] = stage.roadAt(s) ? 1 : 0;
    const id = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    const list = cells.get(id); if (list) list.push(k); else cells.set(id, [k]);
  }
  // Every 20 m, for the lie of the land and for which side of the route a far point is on.
  const coarse = Array.from({ length: Math.floor(stage.length / 20) + 1 }, (_, i) => stage.at(i * 20));
  const mid = { x: coarse.reduce((a, p) => a + p.x, 0) / coarse.length, z: coarse.reduce((a, p) => a + p.z, 0) / coarse.length };
  const spread = Math.max(...coarse.map(p => Math.hypot(p.x - mid.x, p.z - mid.z)));

  const hills = (x: number, z: number) => 6 * Math.sin(x * .013 + Math.sin(z * .009) * 2) * Math.cos(z * .011 + x * .004) + 2.5 * Math.sin(x * .041 + z * .033 + 1.3) + 1.2 * Math.sin(x * .09 - z * .07);
  /** The open country, with no route in it. */
  const far = (x: number, z: number, out: GroundSample) => {
    let weight = 0, sum = 0, best = Infinity, near = 0, side = 0;
    for (const p of coarse) {
      const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz, w = 1 / (d2 + 6400), v = 1 / (d2 + 3600) ** 2;
      weight += w; sum += w * p.y; best = Math.min(best, d2);
      // Which side of the route a point is on, blended between nearby parts of it so that the shore never jumps.
      near += v; side += v * Math.max(-1, Math.min(1, (-dx * Math.cos(p.heading) + dz * Math.sin(p.heading)) / 80));
    }
    const base = sum / weight, away = Math.sqrt(best), lateral = side / near;
    let y: number;
    if (coast) {
      // Right of the route the shore runs down to the seabed; left of it the land climbs to hills.
      out.sea = smooth(.15, .9, lateral);
      const land = base - 5 + hills(x, z) * .6 + smooth(60, 520, away) * smooth(0, -.6, lateral) * 55;
      y = land + (SEABED - land) * out.sea;
    } else {
      out.sea = 0;
      y = base - 9 + hills(x, z) + smooth(spread * .3 + 260, spread * .3 + 1000, away) * 70;
    }
    if (city) {
      const toward = smooth(340, 230, Math.hypot(x - city.x, z - city.z));
      out.sea = Math.max(out.sea, toward); y += (SEABED - y) * toward;
    }
    return y;
  };

  const ground: SpeedGround = {
    sample(x, z, out) {
      const open = far(x, z, out), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      let nearest = -1, best = Infinity;
      for (let i = ci - REACH; i <= ci + REACH; i++) for (let j = cj - REACH; j <= cj + REACH; j++) {
        const list = cells.get(key(i, j));
        if (list) for (const k of list) { const d2 = (x - sx[k]) ** 2 + (z - sz[k]) ** 2; if (d2 < best) { best = d2; nearest = k; } }
      }
      if (nearest < 0) { out.height = open; out.edge = Infinity; out.road = false; return out; }
      const distance = Math.sqrt(best), y = sy[nearest], road = solid[nearest] === 1;
      out.edge = distance - half[nearest]; out.road = road;
      const near = road ? y - under : Math.max(y - CHASM, SEABED);
      // Hills beside the road may rise above it, but only gradually, so they never close in round the camera.
      const capped = Math.min(open, y + 4 + Math.max(0, out.edge - blend) * .8);
      out.height = near + (capped - near) * smooth(1.2, 1.2 + blend, out.edge);
      if (road && out.edge < 1.2) out.sea = 0;
      return out;
    },
    height(x, z) { return ground.sample(x, z, scratch).height; },
  };
  const scratch: GroundSample = { height: 0, edge: 0, road: false, sea: 0 };
  return ground;
}
