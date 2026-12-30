import { rng } from '../math/rng';
import { onDesertCourse } from '../minigames/desertBike';
import { lineDistance } from '../railway/islandLine';
import { SIGNPOSTS } from './signposts';
import { LANDS, TOWNS, VOLCANO, coastInside, continentHeight, landWeights, nearestRoad } from './continent';

/** A table of banded sandstone standing over the desert: too steep to climb, so walked round. */
export interface Butte { readonly x: number; readonly z: number; readonly radius: number; readonly height: number }

function placeButtes(): Butte[] {
  const random = rng(4021), desert = LANDS.find(l => l.id === 'desert')!, found: Butte[] = [];
  for (let attempt = 0; attempt < 4000 && found.length < 16; attempt++) {
    const x = desert.x + (random() - .4) * 560, z = desert.z + (random() - .5) * 400, radius = 7 + random() * 9, height = 14 + random() * 20;
    // Clear of everything there is to walk, ride, race or read, with room to spare all round.
    if (landWeights(x, z).desert < .75 || coastInside(x, z) < 90 || nearestRoad(x, z).distance < radius + 16 || lineDistance(x, z) < radius + 16) continue;
    if (onDesertCourse(x, z, radius + 14) || TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.radius + 40 + radius)) continue;
    if (SIGNPOSTS.some(p => Math.hypot(x - p.x, z - p.z) < radius + 10) || found.some(b => Math.hypot(x - b.x, z - b.z) < b.radius + radius + 22)) continue;
    found.push({ x, z, radius, height });
  }
  return found;
}
export const BUTTES: readonly Butte[] = placeButtes();

export interface StreamPoint { readonly x: number; readonly y: number; readonly z: number; readonly width: number }
/** Lava running down from the crater's rim, along the middle of each stream. */
export const LAVA_STREAMS: readonly (readonly StreamPoint[])[] = [[-2.5, 205], [-1.2, 150], [.35, 170], [2.2, 190]].map(([angle, length], k) => {
  const points: StreamPoint[] = [];
  for (let d = VOLCANO.crater * .82; d <= length; d += 5) {
    const turn = angle + .16 * Math.sin(d * .045 + k * 2) * Math.min(1, d / 90), x = VOLCANO.x + Math.cos(turn) * d, z = VOLCANO.z + Math.sin(turn) * d;
    points.push({ x, z, y: continentHeight(x, z), width: (5.5 + 1.5 * Math.sin(d * .09 + k)) * Math.min(1, (length - d) / 45 + .12) });
  }
  return points;
});
