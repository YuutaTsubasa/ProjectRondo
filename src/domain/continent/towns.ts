import { CONTINENT_ROADS, TOWNS, townGround, type Town, type TownId } from './continent';

/** A building plot: what stands there, where, and which way its front faces (radians, 0 = north, +X turns west). */
export interface TownLot { readonly kind: 'house' | 'post'; readonly x: number; readonly z: number; readonly yaw: number }

/** Directions (radians) in which roads leave a town: no house stands across them. */
export function townExits(town: Town): number[] {
  const exits: number[] = [];
  for (const { path } of CONTINENT_ROADS) for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i];
    if (Math.hypot(x - town.x, z - town.z) > 1) continue;
    for (const j of [i - 1, i + 1]) if (path[j]) exits.push(Math.atan2(path[j][0] - town.x, path[j][1] - town.z));
  }
  return exits;
}
const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/**
 * Houses in two rings round the town square, facing in, leaving the roads open. The first plot beside the
 * first road in is the post office, so arriving travellers pass it.
 */
export function townLots(town: Town): TownLot[] {
  const exits = townExits(town), lots: TownLot[] = [];
  for (const [ring, count] of [[.6, 9], [.9, 14]] as const) {
    const r = town.radius * ring;
    for (let i = 0; i < count; i++) {
      const angle = (i + (ring > .7 ? .5 : 0)) / count * Math.PI * 2;
      if (exits.some(e => gap(angle, e) < 9 / r + .18)) continue;
      lots.push({ kind: 'house', x: town.x + Math.sin(angle) * r, z: town.z + Math.cos(angle) * r, yaw: angle + Math.PI });
    }
  }
  if (exits.length) {
    const inner = lots.filter(l => Math.hypot(l.x - town.x, l.z - town.z) < town.radius * .7);
    const toward = (l: TownLot) => gap(Math.atan2(l.x - town.x, l.z - town.z), exits[0]);
    const post = inner.sort((a, b) => toward(a) - toward(b))[0];
    if (post) lots[lots.indexOf(post)] = { ...post, kind: 'post' };
  }
  return lots;
}
/** Each town's post office, for the mail between towns that comes later. */
export const TOWN_POST_OFFICES: Readonly<Record<TownId, { x: number; y: number; z: number }>> = Object.fromEntries(TOWNS.map(town => {
  const post = townLots(town).find(l => l.kind === 'post')!;
  return [town.id, { x: post.x, y: townGround(town), z: post.z }];
})) as Record<TownId, { x: number; y: number; z: number }>;
