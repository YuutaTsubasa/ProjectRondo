import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CITY_BOUNDS } from '../../domain/city/cityPlan';
import { FIELD_EDGE_Z, MEADOW_BOUNDS } from '../../domain/region/meadow';
import { regionPathDistance } from '../../domain/region/regionLayout';
import { TOWNS, VOLCANO, inCore, landWeights, nearestRoad, type LandId } from '../../domain/continent/continent';
import { noise } from '../city/cityCliffs';

/**
 * The colour of the open ground everywhere: the meadow, the city's hills and the four lands. One set of
 * functions, so that two meshes meeting at a border paint it the same colour and no line shows between them.
 */
export type Rgb = readonly [number, number, number];
/** Light that reaches the shade in the open land: a shaded thing is the same paint cooled toward teal, never grey or black. In the sun it changes nothing, since that is as bright as paint gets. */
export const MEADOW_SHADE = new Color3(0, .07, .13);
const ramp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => { const t = ramp(value); return t * t * (3 - 2 * t); };
const mix = (a: Rgb, b: Rgb, t: number): Rgb => { const k = ramp(t); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };

// Picture-book greens: cool in the hollows, warm and yellow on the rises, with soft-edged patches.
const HOLLOW: Rgb = [.32, .6, .34], GRASS: Rgb = [.42, .69, .28], FRESH: Rgb = [.62, .8, .3], CREST: Rgb = [.78, .86, .4];
const EARTH: Rgb = [.86, .72, .48], MEADOW_SAND: Rgb = [1, .91, .7];
const band = (t: number, edge: number) => ramp((t - edge) / .12 + .5);
function meadowGrass(x: number, z: number, y: number): Rgb {
  const east = -x, patch = (Math.sin(east * .09 + Math.sin(z * .034) * 2) * Math.cos(z * .067) + 1) / 2, rise = ramp((y + 1) / 13);
  let color = mix(HOLLOW, GRASS, band(rise + patch * .3, .2));
  color = mix(color, FRESH, band(patch, .62) * .8);
  color = mix(color, CREST, band(rise, .7) * .7);
  // Small clumps of lighter and darker turf, so the ground is never one flat sheet of colour.
  const turf = .9 + noise(x * .34, 3, z * .34) * .13 + noise(x * .11, 9, z * .11) * .07;
  return [color[0] * turf, color[1] * turf, color[2] * turf];
}
const CITY_GRASS: Rgb = [.36, .47, .27], CITY_DRY: Rgb = [.44, .5, .27];
/** The grass on the city's hills: the meadow's at the edge they share, quieter and darker further in. */
export function cityGrass(x: number, z: number, y: number): Rgb {
  const patch = noise(x * .07, 0, z * .07) * .6 + noise(x * .23, 5, z * .23) * .4, away = smooth((z - FIELD_EDGE_Z) / 50);
  const own = mix(CITY_GRASS, CITY_DRY, (patch - .4) * 1.6);
  return away >= 1 ? own : mix(meadowGrass(x, z, y), own, away);
}
/** The core's own ground at a point, carried on past its edge. */
const coreGround = (x: number, z: number, y: number): Rgb =>
  z < FIELD_EDGE_Z ? mix(meadowGrass(x, z, y), MEADOW_SAND, (-x - 57) / 24) : cityGrass(x, z, y);
/** Metres outside the city and the meadow; 0 inside them. */
export const coreDistance = (x: number, z: number): number =>
  Math.hypot(Math.max(0, x - CITY_BOUNDS.maxX), z - Math.max(MEADOW_BOUNDS.minZ, Math.min(CITY_BOUNDS.maxZ, z)));

/** Metres from the middle of the nearest trail or road. The continent's roads start on the meadow's trails. */
export const roadDistance = (x: number, z: number): number => Math.min(nearestRoad(x, z).distance, inCore(x, z) ? regionPathDistance(x, z) : Infinity);
const ROAD: Rgb = [.7, .58, .42];
/** A worn track with a frayed edge, wide enough in its fade that a 2.5 m grid does not draw it as steps. */
function paintRoad(color: Rgb, x: number, z: number, core: number): Rgb {
  const distance = roadDistance(x, z);
  return distance > 6 ? color : mix(color, mix(EARTH, ROAD, core / 160), (4.3 - distance + (noise(x * .45, 1, z * .45) - .5) * 1.4) / 2);
}

const PALETTE: Record<LandId, { readonly low: Rgb; readonly high: Rgb }> = {
  forest: { low: [.2, .42, .22], high: [.34, .56, .26] },
  desert: { low: [.9, .74, .5], high: [.98, .88, .64] },
  volcano: { low: [.3, .26, .24], high: [.44, .38, .35] },
  ice: { low: [.5, .6, .73], high: [.74, .8, .87] },
};
const ROCK: Rgb = [.55, .54, .52], SNOW: Rgb = [.96, .97, 1], PAVING: Rgb = [.8, .77, .7];
const SAND: Rgb = [.86, .8, .62], SHINGLE: Rgb = [.74, .77, .8], EMBER: Rgb = [.62, .22, .12], ASH: Rgb = [.24, .21, .2];
/** How far out the core's ground still shows through the lands'. */
const CORE_FADE = 130;
function continentGround(x: number, z: number, y: number, core: number): Rgb {
  const weights = landWeights(x, z), stripe = .5 + (Math.sin(x * .031 + Math.sin(z * .019) * 1.7) + Math.sin(z * .027 - x * .013 + 1.3) * .8) / 3.6;
  const sum: [number, number, number] = [0, 0, 0];
  for (const id of Object.keys(weights) as LandId[]) { const c = mix(PALETTE[id].low, PALETTE[id].high, stripe); for (let k = 0; k < 3; k++) sum[k] += c[k] * weights[id]; }
  let color: Rgb = sum;
  // Bare rock high up, snow on the tops except the volcano's warm ash cone; the crater glows.
  color = mix(color, ROCK, ramp((y - 45) / 30) * (1 - weights.ice * .7) * (1 - weights.volcano));
  color = mix(color, ASH, ramp((y - 45) / 40) * weights.volcano);
  color = mix(color, SNOW, ramp((y - 95) / 25) * (1 - weights.volcano));
  color = mix(color, EMBER, (VOLCANO.crater * 1.3 - Math.hypot(x - VOLCANO.x, z - VOLCANO.z)) / 12);
  // A beach wherever the land runs down to the sea, as on the meadow's: black sand under the volcano, pale
  // shingle in the ice.
  color = mix(color, mix(mix(SAND, ASH, weights.volcano), SHINGLE, weights.ice), (2.5 - y) / 2);
  // Out of the core its own ground carries on and gives way bit by bit, in patches rather than along a line.
  if (core < CORE_FADE * 1.3) color = mix(color, coreGround(x, z, y), 1 - smooth((core / CORE_FADE) + (noise(x * .05, 2, z * .05) - .5) * .5 * ramp(core / 30)));
  return color;
}

/** The ground's colour at a point of the meadow or of the lands, trails, roads and towns included. */
export function groundColor(x: number, z: number, y: number): Rgb {
  const core = coreDistance(x, z), inside = inCore(x, z);
  let color = paintRoad(inside ? coreGround(x, z, y) : continentGround(x, z, y, core), x, z, core);
  if (!inside) for (const t of TOWNS) color = mix(color, PAVING, (t.radius * .92 - Math.hypot(x - t.x, z - t.z)) / 4);
  return color;
}
