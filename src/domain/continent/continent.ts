import { CITY_BOUNDS, cityTerrainHeight } from '../city/cityPlan';
import { FIELD_EDGE_Z, MEADOW_BOUNDS, MEADOW_PASSES, meadowHeight } from '../region/meadow';

/**
 * The land beyond the White City and its meadow: four regions, each with its wilds and a town, joined by
 * roads. Axes as everywhere in the region: +Z north, east is -X, so the sea lies at low x and the land runs
 * west (+X) and south (-Z). The city and the meadow (the "core") keep their own ground; the continent
 * meets it seamlessly at their edges. A greybox: shapes and places, not dressing.
 */
export type LandId = 'forest' | 'volcano' | 'desert' | 'ice';
export interface Land {
  readonly id: LandId;
  /** The region's name and the name of its wilds. */
  readonly name: string; readonly wilds: string; readonly english: string;
  /** Roughly the middle of the region: regions meet halfway between these. */
  readonly x: number; readonly z: number;
}
export const LANDS: readonly Land[] = [
  { id: 'forest', name: '妖精之森', wilds: '森林', english: 'FAIRY FOREST', x: 70, z: -600 },
  { id: 'volcano', name: '火山地區', wilds: '火山地帶', english: 'VOLCANIC LANDS', x: 570, z: -640 },
  { id: 'desert', name: '沙漠地區', wilds: '沙漠地帶', english: 'DESERT', x: 490, z: -110 },
  { id: 'ice', name: '冰原地區', wilds: '冰原地帶', english: 'ICEFIELD', x: 370, z: 470 },
];
export type TownId = 'fairy-village' | 'hot-spring' | 'oasis' | 'ice-town';
export interface Town {
  readonly id: TownId; readonly land: LandId; readonly name: string; readonly english: string;
  readonly x: number; readonly z: number;
  /** The flat ground the town stands on. */
  readonly radius: number;
}
export const TOWNS: readonly Town[] = [
  { id: 'fairy-village', land: 'forest', name: '妖精村', english: 'FAIRY VILLAGE', x: 80, z: -640, radius: 72 },
  { id: 'hot-spring', land: 'volcano', name: '溫泉鄉', english: 'HOT SPRING TOWN', x: 420, z: -560, radius: 72 },
  { id: 'oasis', land: 'desert', name: '綠洲之都', english: 'OASIS CAPITAL', x: 500, z: -60, radius: 90 },
  { id: 'ice-town', land: 'ice', name: '冰地鎮', english: 'ICE TOWN', x: 400, z: 420, radius: 72 },
];
/** Everything the continent's ground is built over: the land and a band of shallows round it. */
export const CONTINENT_BOUNDS = { minX: -200, maxX: 1060, minZ: -1100, maxZ: 900 } as const;
/** The volcano's summit, and the crater sunk into it. */
export const VOLCANO = { x: 640, z: -720, height: 150, crater: 30 } as const;

type Path = readonly (readonly [number, number])[];
/**
 * Roads, from the meadow's passes out to the towns and on round a ring. They start on the meadow's own
 * trails, so the first stretch of each runs over the meadow's ground.
 */
export const CONTINENT_ROADS: readonly { readonly name: string; readonly path: Path }[] = [
  { name: '南林道', path: [[18, -145], [5, -215], [MEADOW_PASSES.south.x, -275], [MEADOW_PASSES.south.x, -320], [20, -430], [80, -640]] },
  { name: '西沙道', path: [[64, -170], [120, MEADOW_PASSES.west.z], [MEADOW_PASSES.west.x, MEADOW_PASSES.west.z], [300, -160], [420, -90], [500, -60]] },
  { name: '北冰道', path: [[500, -60], [490, 120], [440, 270], [400, 420]] },
  { name: '熔岩道', path: [[500, -60], [470, -250], [440, -420], [420, -560]] },
  { name: '湯林道', path: [[420, -560], [280, -600], [180, -620], [80, -640]] },
];

/**
 * The east coast, carried on from the meadow's: the land starts down to the sea at x = -SHORE_X and is
 * under water SHORE_WIDTH further east, where the meadow's own shore ends too.
 */
export const SHORE_X = 42, SHORE_WIDTH = 43;
const SEA_FLOOR = -7;

/**
 * The continent's coast on its landward sides (west, south and north): an oval round the four regions, pushed
 * out into capes and pulled in to bays, so the sea goes all the way round and a boat can one day sail it. These
 * are the oval's middle and its reach each way; its east side lies out in the city's sea, past the east shore.
 */
export const COAST = { x: 330, z: -90, west: 600, east: 700, north: 900, south: 860 } as const;
/** Capes and bays: a few slow waves round the oval, as fractions of its radius. */
const coastWave = (angle: number) => .06 * Math.sin(3 * angle + .7) + .045 * Math.sin(5 * angle + 2.1) + .03 * Math.sin(8 * angle + 4) + .015 * Math.sin(13 * angle + 1);
/**
 * Metres from the landward coast, inland positive and out to sea negative. Measured along the oval's radius,
 * which is near enough the true distance for an oval this round.
 */
export function coastInside(x: number, z: number): number {
  const dx = x - COAST.x, dz = z - COAST.z, wide = dx >= 0 ? COAST.west : COAST.east, across = dz >= 0 ? COAST.north : COAST.south;
  const ux = dx / wide, uz = dz / across, r = Math.hypot(ux, uz);
  if (r === 0) return Math.min(wide, across);
  const angle = Math.atan2(uz, ux), scale = Math.hypot(Math.cos(angle) * wide, Math.sin(angle) * across);
  return (1 + coastWave(angle) - r) * scale;
}
/**
 * Where the east shore starts down to the sea. Beside the city and the meadow it is their own beach line; away
 * from them it wanders, inland into bays and out into capes, so the east coast is not ruled straight either.
 */
export function eastShoreX(z: number): number {
  const beyond = Math.max(0, z - CITY_BOUNDS.maxZ, MEADOW_BOUNDS.minZ - z);
  return -SHORE_X + smooth((beyond - 30) / 150) * (15 + 30 * Math.sin(z * .012 + .5) + 18 * Math.sin(z * .031 + 2));
}
/** The land starts down COAST_START in from the coast and is the sea floor COAST_WIDTH further out. */
const COAST_START = 40, COAST_WIDTH = 70;

const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const bump = (x: number, z: number, cx: number, cz: number, width: number) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (width * width));

/** True for the city and the meadow, whose ground is their own. */
export function inCore(x: number, z: number): boolean {
  return x <= CITY_BOUNDS.maxX && z >= MEADOW_BOUNDS.minZ && z <= CITY_BOUNDS.maxZ;
}
/** How far out from the core its ground still pulls the continent's toward its own height. */
const CORE_BLEND = 100;
/**
 * Core ground heights at points of its edge. The city's height tests every terrace and deck, and a
 * chunk's whole row of vertices asks for the same edge point, so each point is worked out once.
 */
const EDGE_HEIGHTS = new Map<string, number>();
function coreEdgeHeight(cx: number, cz: number): number {
  const key = `${cx},${cz}`;
  let y = EDGE_HEIGHTS.get(key);
  if (y === undefined) {
    y = cz < FIELD_EDGE_Z ? meadowHeight(cx, cz) : cityTerrainHeight(cx, cz);
    EDGE_HEIGHTS.set(key, y);
  }
  return y;
}
/** The nearest point of the core and how far away it is. */
function coreEdge(x: number, z: number): { x: number; z: number; distance: number } {
  const cz = Math.max(MEADOW_BOUNDS.minZ, Math.min(CITY_BOUNDS.maxZ, z));
  const cx = Math.max(cz < FIELD_EDGE_Z ? MEADOW_BOUNDS.minX : CITY_BOUNDS.minX, Math.min(CITY_BOUNDS.maxX, x));
  return { x: cx, z: cz, distance: Math.hypot(x - cx, z - cz) };
}

/** Each region's own lie of the land, in metres above the sea's datum. */
const RELIEF: Record<LandId, (x: number, z: number) => number> = {
  // Rolling, wooded hills with a few higher knolls.
  forest: (x, z) => 7 + 4 * Math.sin(x * .031 + Math.cos(z * .017) * 1.7) * Math.cos(z * .027)
    + 12 * bump(x, z, 150, -470, 60) + 10 * bump(x, z, -20, -780, 70) + 8 * bump(x, z, 190, -760, 55),
  // Long dunes across the wind, over a slow swell; the oasis lies in a hollow.
  desert: (x, z) => 15 + 3.4 * Math.sin((x * .8 + z * .6) * .05 + 2 * Math.sin(z * .013)) + 5 * Math.sin(x * .009) * Math.cos(z * .011)
    - 6 * bump(x, z, 500, -60, 130),
  // Basalt foothills climbing to the cone; the crater falls away inside the summit.
  volcano: (x, z) => {
    const d = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    return 14 + 2 * Math.sin(x * .07) * Math.sin(z * .05) + VOLCANO.height * Math.exp(-((d / 150) ** 1.5)) - 48 * Math.exp(-((d / VOLCANO.crater) ** 2));
  },
  // A high, wind-scoured plateau with ridges of old ice and a frozen lake.
  ice: (x, z) => 18 + 5 * Math.sin(x * .021) * Math.cos(z * .026) + 9 * Math.max(0, Math.sin(x * .013 + z * .02)) ** 3
    - 7 * bump(x, z, 280, 560, 70),
};

/** How much each region owns this point: soft near the borders, whole far from them. */
export function landWeights(x: number, z: number): Record<LandId, number> {
  // Asked for at every vertex of the ground, so it makes nothing but its answer.
  const weights: Record<LandId, number> = { forest: 0, volcano: 0, desert: 0, ice: 0 };
  let nearest = Infinity, total = 0;
  for (const land of LANDS) nearest = Math.min(nearest, weights[land.id] = Math.hypot(x - land.x, z - land.z));
  for (const land of LANDS) total += weights[land.id] = Math.exp(-(weights[land.id] - nearest) / 70);
  for (const land of LANDS) weights[land.id] /= total;
  return weights;
}
export function landAt(x: number, z: number): Land {
  const weights = landWeights(x, z);
  return LANDS.reduce((best, land) => weights[land.id] > weights[best.id] ? land : best, LANDS[0]);
}

/** The nearest point on any road outside the core, and how far it is. */
export function nearestRoad(x: number, z: number): { x: number; z: number; distance: number } {
  const best = { x, z, distance: Infinity };
  for (const { path } of CONTINENT_ROADS) for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1][0], az = path[i - 1][1], dx = path[i][0] - ax, dz = path[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const px = ax + dx * t, pz = az + dz * t, distance = Math.hypot(x - px, z - pz);
    if (distance < best.distance) { best.x = px; best.z = pz; best.distance = distance; }
  }
  return best;
}

/** The land before roads level it: regions, the ridges between them, the coast round them, the towns. */
function wildHeight(x: number, z: number, roadDistance: number): number {
  const weights = landWeights(x, z);
  let y = 0;
  for (const land of LANDS) y += weights[land.id] * RELIEF[land.id](x, z);
  // A ridge where two regions meet, broken wherever a road crosses and fading out by the towns.
  let first = Infinity, second = Infinity, town = Infinity;
  for (const land of LANDS) { const d = Math.hypot(x - land.x, z - land.z); if (d < first) { second = first; first = d; } else if (d < second) second = d; }
  for (const t of TOWNS) town = Math.min(town, Math.hypot(x - t.x, z - t.z) - t.radius);
  y += 32 * Math.exp(-(((second - first) / 46) ** 2)) * smooth((roadDistance - 10) / 45) * smooth((town - 20) / 60);
  // The coast: here and there a line of hills stands back from it as a headland; then the land runs down to the
  // sea floor all round, west, south and north as on the city's east shore.
  const inside = coastInside(x, z), along = Math.atan2(z - COAST.z, x - COAST.x);
  y += 26 * Math.max(0, Math.sin(5 * along + 1)) ** 2 * smooth(1 - Math.abs(inside - 95) / 60);
  y += (SEA_FLOOR - y) * Math.max(smooth((COAST_START - inside) / COAST_WIDTH), smooth((eastShoreX(z) - x) / SHORE_WIDTH));
  // Towns stand on level ground at the height the land had at their middle.
  for (const t of TOWNS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.radius + 70) y += (townGround(t) - y) * (1 - smooth((d - t.radius) / 70));
  }
  return y;
}
const TOWN_GROUND = new Map<TownId, number>();
/** A town's level ground: the land's own height at its middle, before ridges or roads. */
export function townGround(town: Town): number {
  let y = TOWN_GROUND.get(town.id);
  if (y === undefined) {
    const weights = landWeights(town.x, town.z);
    y = Math.round(LANDS.reduce((sum, land) => sum + weights[land.id] * RELIEF[land.id](town.x, town.z), 0) * 10) / 10;
    TOWN_GROUND.set(town.id, y);
  }
  return y;
}

/**
 * Ground height outside the core. Roads are levelled across, taking the height of their centre line;
 * near the core the land eases into the meadow's or the city's edge.
 */
export function continentHeight(x: number, z: number): number {
  const road = nearestRoad(x, z);
  let y = wildHeight(x, z, road.distance);
  if (road.distance < 9) y += (wildHeight(road.x, road.z, 0) - y) * (1 - smooth((road.distance - 3.5) / 5.5));
  const edge = coreEdge(x, z);
  // Beyond the blend the core's height would be weighted by zero; skip working it out.
  if (edge.distance >= CORE_BLEND) return y;
  const edgeY = coreEdgeHeight(edge.x, edge.z);
  return edgeY + (y - edgeY) * smooth(edge.distance / CORE_BLEND);
}
/** The bare ground anywhere on the land, the core's own inside it: no streets, stairs or piers. */
export function landHeight(x: number, z: number): number {
  return !inCore(x, z) ? continentHeight(x, z) : z < FIELD_EDGE_Z ? meadowHeight(x, z) : cityTerrainHeight(x, z);
}
/** Whether a point is on the continent outside the core. */
export function onContinent(x: number, z: number): boolean {
  const b = CONTINENT_BOUNDS;
  return !inCore(x, z) && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}
/** The town or the wilds at a point, as the location banner shows it. */
export function continentLocation(x: number, z: number): string {
  const town = TOWNS.find(t => Math.hypot(x - t.x, z - t.z) < t.radius + 25);
  if (town) return `${town.name} · ${town.english}`;
  const land = landAt(x, z);
  return `${land.wilds} · ${land.english}`;
}
