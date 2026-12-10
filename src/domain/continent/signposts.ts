import { CONTINENT_ROADS, TOWNS } from './continent';

/** A board on a signpost: the place it names and the point on the road it points toward. */
export interface SignBoard { readonly text: string; readonly toward: readonly [number, number] }
export interface Signpost { readonly x: number; readonly z: number; readonly boards: readonly SignBoard[] }

const road = (name: string) => CONTINENT_ROADS.find(r => r.name === name)!.path;
const town = (id: string) => TOWNS.find(t => t.id === id)!;
/** The next bend of a road after the point it starts from, or before it, for pointing the way. */
const along = (name: string, from: number, step: 1 | -1) => road(name)[from + step];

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
  { x: 483, z: -72, boards: [{ text: `${town('ice-town').name} · 北冰道`, toward: along('北冰道', 0, 1) }, { text: `${town('hot-spring').name} · 熔岩道`, toward: along('熔岩道', 0, 1) }, { text: '白色王城 · 西沙道', toward: along('西沙道', 5, -1) }] },
  { x: 428, z: -539, boards: [{ text: `${town('fairy-village').name} · 湯林道`, toward: along('湯林道', 0, 1) }, { text: `${town('oasis').name} · 熔岩道`, toward: along('熔岩道', 3, -1) }] },
  { x: 43, z: -615, boards: [{ text: '白色王城 · 南林道', toward: along('南林道', 5, -1) }, { text: `${town('hot-spring').name} · 湯林道`, toward: along('湯林道', 3, -1) }] },
  { x: 410, z: 400, boards: [{ text: `${town('oasis').name} · 北冰道`, toward: along('北冰道', 3, -1) }] },
];
