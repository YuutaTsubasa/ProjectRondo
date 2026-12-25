import type { StageId } from '../stage/stageIds';
import { FIELD_EDGE_Z, MEADOW_BOUNDS, meadowHeight } from '../region/meadow';

/**
 * The White City, still a greybox (plan draft 1). Metres in game coordinates: north is +Z and east
 * (the sea) is -X. The playable region and the preview in tools/greybox both build from this.
 */
export type PlanPoint = readonly [x: number, z: number];
/** A point on a deck's centreline, with its walking height. */
export type DeckPoint = readonly [x: number, z: number, y: number];
export interface CityTerrace { readonly id: string; readonly y: number; readonly outline: readonly PlanPoint[]; /** 'rail' can be seen through but not walked through. */ readonly parapet?: boolean | 'rail' }
/** `solid` stands on the ground, `bridge` can be walked under. */
export interface CityDeck { readonly id: string; readonly half: number; readonly kind: 'solid' | 'bridge'; readonly steps?: boolean; readonly parapet?: boolean; readonly line: readonly DeckPoint[] }
export interface CityMarker { readonly id: StageId | 'parlor'; readonly kind: 'stage' | 'parlor'; readonly name: string; readonly x: number; readonly z: number; readonly y: number }

/** The field keeps its current shoreline, so the sea stays at its current level. */
export const SEA_Y = -3.5;
/** Every solid reaches below the sea so no underside is ever visible. */
export const FOUNDATION_Y = -8;
export const CITY_BOUNDS = { minX: -150, maxX: 200, minZ: -150, maxZ: 390 } as const;
export const CITY_SPAWN = { x: 0, z: -54 } as const;

export const circle = (x: number, z: number, radius: number, sides = 24): PlanPoint[] =>
  Array.from({ length: sides }, (_, i) => [x + Math.cos(i / sides * Math.PI * 2) * radius, z + Math.sin(i / sides * Math.PI * 2) * radius] as const);

const UPPER: readonly PlanPoint[] = [[130, 108], [100, 90], [60, 92], [30, 120], [24, 165], [32, 215], [60, 242], [115, 238], [142, 195], [145, 140]];
/** High enough to look over the town to the harbour. */
const OVERLOOK_Y = 46;
const OVERLOOK: readonly PlanPoint[] = [[-8, 306], [-66, 306], [-70, 336], [-6, 338]];
/** Rock faces: `foot` at `footY`, rising inward to the terrace edge. */
export const CITY_CLIFFS: readonly { readonly top: readonly PlanPoint[]; readonly topY: number; readonly foot: readonly PlanPoint[]; readonly footY: number }[] = [
  { top: UPPER, topY: 30, foot: UPPER.map(([x, z]) => [82 + (x - 82) * 1.11, 165 + (z - 165) * 1.1] as const), footY: 6 },
  { top: OVERLOOK, topY: OVERLOOK_Y, foot: [[-2, 300], [-74, 299], [-80, 342], [2, 345]], footY: 6 },
];

export const CITY_TERRACES: readonly CityTerrace[] = [
  { id: 'gate-yard', y: 0, outline: [[50, -63], [-62, -63], [-62, -36], [50, -36]] },
  { id: 'quay', y: 2, outline: [[50, -36], [3.45, -36], [2.18, -20], [-5.82, -20], [-4.55, -36], [-62, -36], [-60, -22], [-50, 10], [-46, 50], [-46, 125], [-54, 165], [-72, 205], [-80, 225], [-62, 262], [-20, 262], [12, 240], [26, 215], [18, 165], [24, 118], [40, 84], [62, 44], [50, -5]] },
  { id: 'lower-town', y: 6, parapet: true, outline: [[50, -5], [.5, -5], [-3.9, 18], [-10.8, 18], [-26, 20], [-28, 125], [-34, 165], [-50, 205], [-52, 250], [-20, 262], [12, 240], [26, 215], [18, 165], [24, 118], [40, 84], [62, 44]] },
  { id: 'member-terrace', y: 12, parapet: true, outline: [[14, 94], [-13, 94], [-15.5, 125], [-18, 165], [-30, 205], [-36.5, 216], [-40.5, 223.2], [-44.5, 229.8], [-38.5, 234.2], [-20, 262], [12, 240], [26, 215], [18, 165], [24, 118]] },
  { id: 'stair-landing-1', y: 15, parapet: true, outline: circle(54, 50, 11) },
  { id: 'stair-landing-2', y: 21, parapet: true, outline: circle(22, 76, 6.5) },
  { id: 'upper-town', y: 30, parapet: true, outline: UPPER },
  { id: 'north-overlook', y: OVERLOOK_Y, parapet: 'rail', outline: OVERLOOK },
  { id: 'palace-terrace', y: 36, parapet: true, outline: [[120, 150], [46, 150], [42, 212], [66, 230], [110, 227], [126, 190]] },
  { id: 'south-light-pad', y: 2, outline: circle(-134, 48, 7) },
  { id: 'north-light-pad', y: 2, outline: circle(-140, 150, 7) },
];

const pier = (z: number): CityDeck => ({ id: `pier-${z}`, half: 2, kind: 'bridge', line: [[-44, z, 2], [-46.5, z + .1, 2], [-57, z + .9, -1], [-84, z + 3, -1]] });
/** Slopes carry a short flat tail at each end so they always overlap the surface they meet. */
export const CITY_DECKS: readonly CityDeck[] = [
  { id: 'gate-slope', half: 4, kind: 'solid', line: [[-.4, -38, 0], [-.55, -36, 0], [-1.82, -20, 2], [-2, -18, 2]] },
  { id: 'south-street', half: 3.5, kind: 'solid', line: [[-3.5, -2.5, 2], [-3.76, -1, 2], [-7.35, 18, 6], [-7.75, 20, 6]] },
  { id: 'quay-steps', half: 3, kind: 'solid', steps: true, line: [[-25, 49.9, 6], [-27, 50.1, 6], [-38, 51.6, 2], [-40, 51.9, 2]] },
  { id: 'member-street', half: 3.5, kind: 'solid', line: [[-9.3, 65.5, 6], [-9.2, 67.5, 6], [-8.1, 94, 12], [-8, 97, 12]] },
  { id: 'harbour-slope', half: 3, kind: 'solid', line: [[-35.8, 221, 12], [-38.5, 219.6, 12], [-64.5, 205.8, 2], [-66.3, 204.8, 2]] },
  // Level turns: a sloping mitred corner would twist.
  { id: 'north-road', half: 3.5, kind: 'solid', parapet: true, line: [[-39.7, 229.6, 12], [-41.5, 232, 12], [-52, 246, 16.36], [-75.7, 266.1, 24.11], [-78, 268, 24.11], [-76.9, 270.8, 24.11], [-73.1, 281.2, 26.87], [-72, 284, 26.87], [-69, 283.6, 26.87], [-17, 276.4, 39.96], [-14, 276, 39.96], [-13.6, 279, 39.96], [-12.4, 287, 41.98], [-12, 290, 41.98], [-14, 292.2, 41.98], [-25, 304, 46], [-27.5, 308, 46]] },
  { id: 'grand-stair-1', half: 3, kind: 'solid', steps: true, parapet: true, line: [[4.6, 55.9, 6], [7, 55.6, 6], [43.1, 51.3, 15], [45.1, 51.1, 15]] },
  { id: 'grand-stair-2', half: 3, kind: 'solid', steps: true, parapet: true, line: [[47, 55.7, 15], [45.46, 56.94, 15], [27.04, 71.9, 21], [25.5, 73.2, 21]] },
  { id: 'grand-stair-3', half: 3, kind: 'solid', steps: true, parapet: true, line: [[26.1, 77.9, 21], [27.9, 78.7, 21], [59, 92.9, 30], [64, 95.2, 30]] },
  { id: 'palace-steps', half: 6, kind: 'solid', steps: true, line: [[82, 131, 30], [82, 133, 30], [82, 150, 36], [82, 152, 36]] },
  // The water comes from the northern hills, so the deck climbs towards the overlook.
  { id: 'aqueduct', half: 3.5, kind: 'bridge', parapet: true, line: [[122.3, 223, 30], [121.9, 227, 30], [118, 264, 33.32], [72, 300, 38.53], [8, 318, 44.46], [-9, 320.8, 46], [-12, 321.3, 46]] },
  { id: 'south-breakwater', half: 2.8, kind: 'solid', line: [[-56, -18.6, 2], [-100, -6, 2], [-128, 22, 2], [-134, 46, 2]] },
  { id: 'north-breakwater', half: 2.8, kind: 'solid', line: [[-72, 212.7, 2], [-118, 204, 2], [-138, 182, 2], [-140, 152, 2]] },
  ...[48, 86, 124].map(pier),
];
/** Flat streets: paint only, the terrace below carries them. */
export const CITY_STREETS: readonly { readonly y: number; readonly half: number; readonly line: readonly PlanPoint[] }[] = [
  { y: 0, half: 4, line: [[0, -63], [0, -43], [-.5, -37]] },
  { y: 2, half: 3.5, line: [[-1.9, -19], [-3, -5], [-3.6, -2]] },
  { y: 2, half: 3, line: [[-3, -5], [-40, -5], [-44, 12], [-41, 52], [-41, 124], [-49, 166], [-66, 205]] },
  { y: 6, half: 3.5, line: [[-7.6, 19], [-10, 32], [-10, 36]] },
  { y: 12, half: 3.5, line: [[-8, 96], [-12, 143], [-20, 190], [-34, 222], [-41, 231.3]] },
  { y: 30, half: 3, line: [[63, 94.8], [68, 97], [76, 110]] },
  { y: 30, half: 3, line: [[95, 128], [128, 148], [133, 190], [122.3, 224]] },
  { y: 36, half: 5, line: [[82, 151], [82, 168]] },
];
export const CITY_SQUARES: readonly { readonly y: number; readonly outline: readonly PlanPoint[] }[] = [
  { y: 6, outline: circle(-10, 50, 16.5, 40) }, { y: 30, outline: circle(82, 120, 15, 40) },
  // The overlook's temple floor, and the paths to it from the aqueduct and the road.
  { y: 46, outline: circle(-46, 321, 9.4, 40) }, { y: 46, outline: [[-12, 318], [-12, 324], [-38, 324], [-38, 318]] }, { y: 46, outline: [[-24.5, 309.9], [-30.5, 306.1], [-30.5, 318], [-24.5, 318]] },
];

/** Building plots as plain masses; `height` is above the plot. */
export const CITY_LOTS: readonly { readonly y: number; readonly height: number; readonly outline: readonly PlanPoint[] }[] = [
  // Kept low: the main tower has to show over it from the south gate.
  { y: 2, height: 6, outline: [[30, -34], [9, -34], [7, -8], [30, -8]] },
  { y: 2, height: 9, outline: [[-9, -34], [-34, -34], [-32, -9], [-13, -9]] },
  { y: 6, height: 8, outline: [[32, -2], [6, -2], [2, 26], [34, 26]] },
  { y: 2, height: 10, outline: [[-14, -1], [-34, -1], [-33, 18], [-18, 18]] },
  { y: 2, height: 10, outline: [[-31, 62], [-37, 62], [-37, 118], [-31, 118]] },
  { y: 6, height: 9, outline: [[-17, 82], [-25, 82], [-25, 120], [-18, 120]] },
  { y: 12, height: 8, outline: [[10, 104], [-1, 104], [-7, 140], [12, 140]] },
  // The two narrow lower-town rows over the north quay keep a walk between their fronts and the parapet.
  { y: 6, height: 11, outline: [[-18.5, 128], [-26, 128], [-30.8, 160], [-23.3, 160]] },
  { y: 12, height: 9, outline: [[12, 146], [-6, 146], [-13, 186], [14, 186]] },
  { y: 6, height: 10, outline: [[-24, 168], [-32.5, 168], [-44.5, 198], [-36, 198]] },
  { y: 12, height: 8, outline: [[18, 193], [-14, 193], [-22, 216], [18, 212]] },
  { y: 2, height: 10, outline: [[-52, 219], [-67, 211.5], [-70, 222], [-58, 234], [-51.6, 231]] },
  { y: 12, height: 9, outline: [[6, 220], [-24, 224], [-32, 236], [-18, 254], [6, 238]] },
  { y: 30, height: 8, outline: [[134, 126], [127, 113.7], [108, 102], [101, 107], [104, 127], [134, 141]] },
  { y: 30, height: 8, outline: [[58, 112], [48, 112], [40, 120], [36, 142], [58, 142]] },
  { y: 36, height: 16, outline: [[110, 176], [96, 176], [96, 168], [68, 168], [68, 176], [54, 176], [54, 202], [68, 202], [68, 212], [96, 212], [96, 202], [110, 202]] },
];
/** Landmark silhouettes: a shaft, and a spire ending at `top`. */
export const CITY_TOWERS = [
  { id: 'main-tower', x: 82, z: 190, half: 5, base: 36, shaft: 84, top: 98 },
  { id: 'white-tower', x: -10, z: 50, half: 3.7, base: 6, shaft: 21, top: 26 },
  { id: 'south-light', x: -134, z: 48, half: 3.6, base: 2, shaft: 17, top: 22 },
  { id: 'north-light', x: -140, z: 150, half: 3.6, base: 2, shaft: 17, top: 22 },
  { id: 'gate-west', x: 5.7, z: -43, half: 2.6, base: 0, shaft: 11, top: 15 },
  { id: 'gate-east', x: -5.7, z: -43, half: 2.6, base: 0, shaft: 11, top: 15 },
] as const;

const markers = (kind: CityMarker['kind'], rows: readonly (readonly [CityMarker['id'], string, number, number, number])[]): CityMarker[] => rows.map(([id, name, x, z, y]) => ({ id, kind, name, x, z, y }));
export const CITY_MARKERS: readonly CityMarker[] = [
  // Only the main stage is entered from the city; the others are played from EXTRA.
  ...markers('stage', [['town-1', '白城縱走', -52, -8, 2]]),
  ...markers('parlor', [['parlor', '白石台麻館', -13.75, 2.44, 2]]),
];

const ASCENT: readonly PlanPoint[] = [[7, 55.6], [44, 51.2], [50, 52.5], [27, 72], [22, 76], [28, 78.8], [62, 94.3], [68, 97], [76, 110], [82, 120]];
export type CityRouteId = 'palace' | 'loop';
/** Walks proving the plan: both are run by the physics test and by the preview's autopilot. */
export const CITY_ROUTES: Record<CityRouteId, readonly PlanPoint[]> = {
  palace: [[0, -43], [-3, -5], [-8.7, 25], [-4, 41], ...ASCENT, [82, 131], [82, 152], [82, 163]],
  loop: [[-4, 45], ...ASCENT, [95, 128], [128, 148], [133, 190], [122.3, 224], [118, 264], [72, 300], [8, 318], [-12, 321.3], [-28.5, 311], [-25, 304], [-12, 290], [-14, 276], [-72, 284], [-78, 268], [-52, 246], [-41, 231.3], [-34, 222], [-20, 190], [-12, 143], [-8, 96], [-9.2, 67], [-4, 56], [-4, 45]],
};

export function insideOutline(x: number, z: number, outline: readonly PlanPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[i], [bx, bz] = outline[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
/** The rectangle round some plan points, a hair larger so rounding never leaves out a point on its edge. */
interface Box { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
function boxOf(points: readonly (readonly number[])[]): Box {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of points) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  return { minX: minX - 1e-6, maxX: maxX + 1e-6, minZ: minZ - 1e-6, maxZ: maxZ + 1e-6 };
}
const beyond = (box: Box, x: number, z: number, by = 0) => x < box.minX - by || x > box.maxX + by || z < box.minZ - by || z > box.maxZ + by;
/** Building the city asks these heights millions of times, nearly always of terraces and decks somewhere else. */
const TERRACE_BOXES = CITY_TERRACES.map(t => boxOf(t.outline)), LOT_BOXES = CITY_LOTS.map(lot => boxOf(lot.outline)), DECK_BOXES = new WeakMap<CityDeck, Box>();
/** The highest terrace at or below `ceiling` here, or null. */
export function terraceHeight(x: number, z: number, ceiling = Infinity): number | null {
  let best: number | null = null;
  for (let i = 0; i < CITY_TERRACES.length; i++) {
    const { y, outline } = CITY_TERRACES[i];
    if (y <= ceiling && (best === null || y > best) && !beyond(TERRACE_BOXES[i], x, z) && insideOutline(x, z, outline)) best = y;
  }
  return best;
}
/** Whether a building stands here. */
export const onCityLot = (x: number, z: number): boolean => CITY_LOTS.some((lot, i) => !beyond(LOT_BOXES[i], x, z) && insideOutline(x, z, lot.outline));
/** Walking height of a deck at a point, or null beside it. */
export function deckHeight(deck: CityDeck, x: number, z: number, margin = 0): number | null {
  let box = DECK_BOXES.get(deck);
  if (!box) DECK_BOXES.set(deck, box = boxOf(deck.line));
  if (beyond(box, x, z, deck.half + margin)) return null;
  let best = deck.half + margin, height: number | null = null;
  for (let i = 1; i < deck.line.length; i++) {
    const [ax, az, ay] = deck.line[i - 1], [bx, bz, by] = deck.line[i], dx = bx - ax, dz = bz - az;
    const along = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz);
    if ((i === 1 && along < 0) || (i === deck.line.length - 1 && along > 1)) continue;
    const t = Math.max(0, Math.min(1, along)), distance = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (distance <= best) { best = distance; height = ay + (by - ay) * t; }
  }
  return height;
}

const smooth = (value: number) => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
const COAST: readonly PlanPoint[] = [[-84, -100], [-80, -63], [-60, -22], [-50, 10], [-46, 50], [-46, 125], [-54, 165], [-72, 205], [-90, 245], [-98, 300], [-96, 360], [-90, 420]];
function coastX(z: number): number {
  const i = Math.max(1, COAST.findIndex(point => point[1] >= z)), [ax, az] = COAST[i - 1], [bx, bz] = COAST[i];
  return ax + (bx - ax) * Math.max(0, Math.min(1, (z - az) / (bz - az)));
}
function segmentDistance(x: number, z: number, [ax, az]: PlanPoint, [bx, bz]: PlanPoint): number {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
function hillside(x: number, z: number): number {
  const west = 20 * smooth((x - 95) / 70), valley = 3 * smooth((z - 200) / 60), north = 20 * smooth((z - 338) / 50);
  // Meets the member terrace's back edge, so a fall into the valley can be walked out of.
  const bank = 4 * Math.exp(-((segmentDistance(x, z, [22, 225], [-20, 262]) / 16) ** 2));
  // Carries the overlook road's upper turns.
  const knoll = 28 * Math.exp(-((segmentDistance(x, z, [-62, 294], [-22, 294]) / 18) ** 2));
  const land = (5.2 + west + valley + north + bank + knoll) * smooth((z - FIELD_EDGE_Z) / 30);
  return land + (FOUNDATION_Y - land) * smooth((coastX(z) - x + 14) / 16);
}
/** The highest terrace or deck at or below `ceiling` here, or null. */
function builtHeight(x: number, z: number, decks: readonly CityDeck[], ceiling = Infinity): number | null {
  let best = terraceHeight(x, z, ceiling);
  for (const deck of decks) { const y = deckHeight(deck, x, z); if (y !== null && y <= ceiling && (best === null || y > best)) best = y; }
  return best;
}
const SOLID_DECKS = CITY_DECKS.filter(deck => deck.kind === 'solid');
/** Wider than a terrain cell's diagonal: a high vertex must never pull a triangle through paving. */
const CLEARANCE_OFFSETS: readonly PlanPoint[] = [[0, 0], ...circle(0, 0, 3.7, 8)];
/** Natural ground around and beneath the city; the existing field south of the gate is unchanged. */
export function cityTerrainHeight(x: number, z: number): number {
  if (z <= FIELD_EDGE_Z) return x < MEADOW_BOUNDS.minX ? FOUNDATION_Y : meadowHeight(x, z);
  let ground = hillside(x, z);
  for (const [dx, dz] of CLEARANCE_OFFSETS) { const y = builtHeight(x + dx, z + dz, SOLID_DECKS); if (y !== null) ground = Math.min(ground, y - .5); }
  return ground;
}
/** Whether solid ground, a terrace or a breakwater stands out of the sea here. Piers do not count. */
export function isLand(x: number, z: number): boolean {
  if (terraceHeight(x, z) !== null || SOLID_DECKS.some(deck => deckHeight(deck, x, z) !== null)) return true;
  return z <= FIELD_EDGE_Z ? x >= MEADOW_BOUNDS.minX && meadowHeight(x, z) > SEA_Y : hillside(x, z) > SEA_Y;
}
/**
 * The highest walkable surface at or below `ceiling`. Unlike the current town's one-height query this
 * answers for both the aqueduct and the valley under it.
 */
export function citySurfaceHeight(x: number, z: number, ceiling: number): number | null {
  const ground = cityTerrainHeight(x, z), built = builtHeight(x, z, CITY_DECKS, ceiling);
  return ground <= ceiling && (built === null || ground > built) ? ground : built;
}
const TERRACE_NAMES: Record<string, string> = {
  'gate-yard': '王城南門 · CITY GATE', quay: '港口碼頭 · HARBOUR QUAY', 'lower-town': '下城 · LOWER TOWN', 'member-terrace': '成員街 · MEMBER STREET',
  'stair-landing-1': '大階梯 · GRAND STAIR', 'stair-landing-2': '大階梯 · GRAND STAIR', 'upper-town': '上城 · UPPER TOWN', 'palace-terrace': '白色王宮 · WHITE PALACE',
  'north-overlook': '北眺望台 · NORTH OVERLOOK', 'south-light-pad': '南燈塔 · SOUTH LIGHT', 'north-light-pad': '北燈塔 · NORTH LIGHT',
};
const DECK_NAMES: readonly (readonly [prefix: string, name: string])[] = [['aqueduct', '引水橋 · AQUEDUCT'], ['grand-stair', '大階梯 · GRAND STAIR'], ['north-road', '北坡道 · NORTH ROAD'], ['south-breakwater', '南防波堤 · SOUTH BREAKWATER'], ['north-breakwater', '北防波堤 · NORTH BREAKWATER'], ['pier', '碼頭棧橋 · PIER']];
/** Names the surface under a player at height `y`. */
export function cityLocation(x: number, y: number, z: number): string {
  const terrace = CITY_TERRACES.filter(t => t.y <= y && insideOutline(x, z, t.outline)).sort((a, b) => b.y - a.y)[0];
  const deck = CITY_DECKS.find(d => { const h = deckHeight(d, x, z); return h !== null && h <= y && (!terrace || h > terrace.y); });
  const deckName = deck && DECK_NAMES.find(([prefix]) => deck.id.startsWith(prefix))?.[1];
  if (deckName) return deckName;
  if (!terrace) return deck ? '南門街 · SOUTH STREET' : '王城郊外 · CITY OUTSKIRTS';
  if (terrace.id === 'quay' && x > -38 && z < 20) return '南門街 · SOUTH STREET';
  if (terrace.id === 'lower-town' && Math.hypot(x + 10, z - 50) < 18) return '白塔廣場 · TOWER SQUARE';
  return TERRACE_NAMES[terrace.id];
}
/** In the sea, below the world or off the map. The ceiling clears the 98 m tower. */
export function outsideCity(x: number, y: number, z: number): boolean {
  const b = CITY_BOUNDS;
  return ![x, y, z].every(Number.isFinite) || y < SEA_Y + .6 || y > 200 || x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ;
}

const WAYPOINT_RADIUS = 1.2;
/** World X/Z direction toward the route's next waypoint; done once the last one is reached. */
export function followRoute(route: readonly PlanPoint[], index: number, x: number, z: number): { index: number; done: boolean; x: number; z: number } {
  let next = index;
  while (next < route.length && Math.hypot(route[next][0] - x, route[next][1] - z) < WAYPOINT_RADIUS) next++;
  if (next >= route.length) return { index: next, done: true, x: 0, z: 0 };
  const dx = route[next][0] - x, dz = route[next][1] - z, length = Math.hypot(dx, dz);
  return { index: next, done: false, x: dx / length, z: dz / length };
}
