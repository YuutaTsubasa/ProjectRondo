import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CITY_BOUNDS } from '../../domain/city/cityPlan';
import { FIELD_EDGE_Z, MEADOW_BOUNDS } from '../../domain/region/meadow';
import { regionPathDistance } from '../../domain/region/regionLayout';
import { TOWNS, VOLCANO, inCore, landWeights, nearestRoad, type LandId, type TownId } from '../../domain/continent/continent';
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

/**
 * The colours of the four lands, as picture-book as the meadow's: each is a few paints laid in soft-edged patches of
 * the size a hill shows, with smaller flecks over them, so that no slope is one flat sheet.
 */
const patches = (x: number, z: number, size: number, seed: number) => noise(x / size, seed, z / size) * .7 + noise(x / size * 2.7, seed + 7, z / size * 2.7) * .3;
const fleck = (color: Rgb, x: number, z: number, strength: number): Rgb => { const k = 1 + (noise(x * .3, 3, z * .3) - .5) * strength; return [color[0] * k, color[1] * k, color[2] * k]; };
const MOSS: Rgb = [.22, .47, .29], FERN: Rgb = [.36, .62, .29], GLADE: Rgb = [.6, .79, .33], BLUEBELL: Rgb = [.5, .6, .72];
const DUNE_SHADE: Rgb = [.88, .66, .42], DUNE: Rgb = [.97, .81, .53], DUNE_CREST: Rgb = [1.04, .94, .7], RED_EARTH: Rgb = [.84, .52, .35];
const CINDER: Rgb = [.27, .24, .28], CLINKER: Rgb = [.42, .35, .35], RUST: Rgb = [.62, .34, .24], SULPHUR: Rgb = [.7, .6, .4], HEATH: Rgb = [.44, .5, .29];
const SNOW_HOLLOW: Rgb = [.62, .76, .95], SNOW_FIELD: Rgb = [.86, .93, 1.02], SNOW_CREST: Rgb = [1.05, 1.06, 1.08], OLD_ICE: Rgb = [.5, .79, .93];
const LAND_PAINT: Record<LandId, (x: number, z: number, y: number) => Rgb> = {
  forest(x, z) {
    const light = patches(x, z, 34, 1);
    let color = mix(mix(MOSS, FERN, band(light, .4)), GLADE, band(light, .64));
    color = mix(color, BLUEBELL, band(patches(x, z, 21, 40), .74) * .75);
    return fleck(color, x, z, .3);
  },
  desert(x, z) {
    // The crests run as the dunes do, across the wind; their lee is the shaded side.
    const dune = (Math.sin((x * .8 + z * .6) * .05 + 2 * Math.sin(z * .013) - .7) + 1) / 2, ripple = Math.sin((x * .8 + z * .6) * .55 + patches(x, z, 30, 2) * 9);
    let color = mix(mix(DUNE_SHADE, DUNE, band(dune, .3)), DUNE_CREST, band(dune, .76));
    color = mix(color, RED_EARTH, band(patches(x, z, 52, 21), .66) * .8);
    return fleck([color[0] * (1 + ripple * .025), color[1] * (1 + ripple * .035), color[2] * (1 + ripple * .05)], x, z, .1);
  },
  volcano(x, z, y) {
    const rough = patches(x, z, 30, 5), low = ramp((26 - y) / 12);
    let color = mix(CINDER, CLINKER, band(rough, .5));
    color = mix(color, RUST, band(patches(x, z, 44, 60), .6) * .85);
    color = mix(color, HEATH, low * band(patches(x, z, 26, 80), .42));
    return fleck(mix(color, SULPHUR, band(patches(x, z, 19, 33), .8) * .6), x, z, .34);
  },
  ice(x, z) {
    const drift = patches(x, z, 40, 9) + .12 * Math.sin((x * .6 - z * .8) * .16);
    let color = mix(mix(SNOW_HOLLOW, SNOW_FIELD, band(drift, .36)), SNOW_CREST, band(drift, .58));
    color = mix(color, OLD_ICE, band(patches(x, z, 28, 70), .72) * .8);
    // One great sheet of it, swept bare, lying over the slope below the plateau.
    color = mix(color, OLD_ICE, (46 + 16 * (noise(x * .06, 90, z * .06) - .5) - Math.hypot(x - 280, z - 560)) / 5);
    return fleck(color, x, z, .07);
  },
};
/** What a town's streets are trodden out of. */
const TOWN_PAVING: Record<TownId, Rgb> = { 'fairy-village': [.74, .7, .5], 'hot-spring': [.6, .54, .5], oasis: [.96, .84, .62], 'ice-town': [.8, .87, .97] };
const ROCK: Rgb = [.55, .54, .52], SNOW: Rgb = [.96, .97, 1];
const SAND: Rgb = [.86, .8, .62], SHINGLE: Rgb = [.74, .77, .8], EMBER: Rgb = [.62, .22, .12], ASH: Rgb = [.24, .21, .2];
/** How far out the core's ground still shows through the lands'. */
const CORE_FADE = 130;
function continentGround(x: number, z: number, y: number, core: number): Rgb {
  const weights = landWeights(x, z), sum: [number, number, number] = [0, 0, 0];
  for (const id of Object.keys(weights) as LandId[]) { if (weights[id] < .004) continue; const c = LAND_PAINT[id](x, z, y); for (let k = 0; k < 3; k++) sum[k] += c[k] * weights[id]; }
  let color: Rgb = sum;
  // Bare rock high up, snow on the tops except the volcano's warm ash cone; the crater glows.
  color = mix(color, ROCK, ramp((y - 45) / 30) * (1 - weights.ice) * (1 - weights.volcano) * .75);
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
  if (!inside) for (const t of TOWNS) color = mix(color, fleck(TOWN_PAVING[t.id], x, z, .12), (t.radius * .92 - Math.hypot(x - t.x, z - t.z)) / 4);
  return color;
}
