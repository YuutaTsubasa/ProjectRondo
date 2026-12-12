import { CONTINENT_ROADS, TOWNS } from './continent';

/** A board on a signpost: the place it names and the point on the road it points toward. */
export interface SignBoard { readonly text: string; readonly toward: readonly [number, number] }
export interface Signpost { readonly x: number; readonly z: number; readonly boards: readonly SignBoard[] }

const road = (name: string) => CONTINENT_ROADS.find(r => r.name === name)!.path;
const town = (id: string) => TOWNS.find(t => t.id === id)!;
/** The next bend of a road after the point it starts from, or before it, for pointing the way. */
const along = (name: string, from: number, step: 1 | -1) => road(name)[from + step];
/**
 * A post at a town's gate: beside the road where it reaches the town's edge, on the left of someone walking in.
 * `from` is the index of the town's point on the road, `step` the way out of town along it.
 */
function gate(id: string, name: string, from: number, step: 1 | -1): { x: number; z: number } {
  const t = town(id), [nx, nz] = along(name, from, step), d = Math.hypot(nx - t.x, nz - t.z), ux = (nx - t.x) / d, uz = (nz - t.z) / d;
  const out = t.radius + 8;
  return { x: Math.round(t.x + ux * out - uz * 7), z: Math.round(t.z + uz * out + ux * 7) };
}

/**
 * Where the roads part, a post beside the way with a board per road. Wherever a road leaves the meadow or a
 * town, someone walking it can read where it goes.
 */
export const SIGNPOSTS: readonly Signpost[] = [
  // In the meadow, where the two roads leave its trails.
  { x: 24, z: -140, boards: [{ text: `${town('fairy-village').name} · 南林道`, toward: along('南林道', 0, 1) }, { text: '白色王城', toward: [0, -118] }] },
  { x: 66, z: -163, boards: [{ text: `${town('oasis').name} · 西沙道`, toward: along('西沙道', 0, 1) }, { text: '白色王城', toward: [18, -145] }] },
  // Over the passes.
  { x: -4, z: -305, boards: [{ text: `${town('fairy-village').name}`, toward: along('南林道', 3, 1) }, { text: '白宮草原', toward: along('南林道', 3, -1) }] },
  { x: 206, z: -183, boards: [{ text: `${town('oasis').name}`, toward: along('西沙道', 2, 1) }, { text: '白宮草原', toward: along('西沙道', 2, -1) }] },
  // At the towns' gates.
  { ...gate('oasis', '西沙道', 5, -1), boards: [{ text: `${town('ice-town').name} · 北冰道`, toward: along('北冰道', 0, 1) }, { text: `${town('hot-spring').name} · 熔岩道`, toward: along('熔岩道', 0, 1) }, { text: '白色王城 · 西沙道', toward: along('西沙道', 5, -1) }] },
  { ...gate('hot-spring', '熔岩道', 3, -1), boards: [{ text: `${town('fairy-village').name} · 湯林道`, toward: along('湯林道', 0, 1) }, { text: `${town('oasis').name} · 熔岩道`, toward: along('熔岩道', 3, -1) }] },
  { ...gate('fairy-village', '南林道', 5, -1), boards: [{ text: '白色王城 · 南林道', toward: along('南林道', 5, -1) }, { text: `${town('hot-spring').name} · 湯林道`, toward: along('湯林道', 3, -1) }] },
  { ...gate('ice-town', '北冰道', 3, -1), boards: [{ text: `${town('oasis').name} · 北冰道`, toward: along('北冰道', 3, -1) }] },
];
