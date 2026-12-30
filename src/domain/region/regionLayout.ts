import { STATIONS, type StationId } from '../railway/islandLine';
import { stationFoot } from '../railway/stationPlan';
import type { CityStageId } from '../stage/stageIds';
import { CITY_BOUNDS, CITY_MARKERS, cityLocation, citySurfaceHeight, cityTerrainHeight, outsideCity } from '../city/cityPlan';
import { FIELD_EDGE_Z, MEADOW_BOUNDS, MEADOW_SITES, meadowHeight } from './meadow';
import { JETTY_DECK_Y, onJetty } from '../fishing/jetty';
import { continentHeight, continentLocation, onContinent } from '../continent/continent';
import { POST_OFFICE, POST_OFFICE_NAME } from '../post/postOffice';
import { GALLERY_ENTRANCE, GALLERY_NAME } from '../town/gallery';

/** The city's southern edge: north of it is the city, south of it is the meadow. */
export const REGION_TOWN_EDGE_Z = FIELD_EDGE_Z;

export type RegionPlaceId = 'signal' | 'homecoming' | 'ridge' | 'cove' | 'watch' | 'parlor' | 'post' | 'gallery' | `station-${StationId}` | OverworldStageId;
export interface RegionPlace {
  readonly id: RegionPlaceId;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly kind: 'expedition' | 'vista' | 'parlor' | 'post' | 'gallery' | 'station';
  readonly description: string;
}
export const REGION_BOUNDS = { minX: CITY_BOUNDS.minX, maxX: CITY_BOUNDS.maxX, minZ: MEADOW_BOUNDS.minZ, maxZ: CITY_BOUNDS.maxZ } as const;
/** Outside the south gate, looking in. */
export const REGION_SPAWN = { x: 0, y: 1.3, z: -54 } as const;
export const REGION_SPAWN_FACING = { x: 0, z: 1 } as const;

/** The overworld's stages: only the main stage. The others stay playable, and keep their records, from EXTRA. */
export const OVERWORLD_STAGE_IDS = ['town-1'] as const satisfies readonly CityStageId[];
export type OverworldStageId = typeof OVERWORLD_STAGE_IDS[number];
const DESCRIPTIONS: Record<OverworldStageId, string> = {
  'town-1': '南碼頭與防波堤的交界，主關卡的入口：走進白城的幻境，穿過街巷與港灣、攀上崖壁，一路爬上主塔。',
};
export const isOverworldStage = (id: string): id is OverworldStageId => (OVERWORLD_STAGE_IDS as readonly string[]).includes(id);
export const REGION_PLACES: readonly RegionPlace[] = [
  ...CITY_MARKERS.flatMap(({ id, name, x, z }): RegionPlace[] => isOverworldStage(id) ? [{ id, name, x, z, kind: 'expedition', description: DESCRIPTIONS[id] }] : []),
  { id: 'homecoming', name: '白塔廣場', x: -14.6, z: 40, kind: 'vista', description: '王城正中央的廣場，往哪裡走都會經過。' },
  { id: 'signal', name: '白石環', ...MEADOW_SITES.signal, kind: 'vista', description: '南門外草原上的一圈白石柱，風很大，草很軟。' },
  { id: 'ridge', name: '西風山脊', ...MEADOW_SITES.ridge, kind: 'vista', description: '循著緩坡登高，眺望城牆、草海與遠洋。' },
  { id: 'cove', name: '潮音海灣', ...MEADOW_SITES.cove, kind: 'vista', description: '石岸環抱的小灣，遠方帆影沿著海面行進。' },
  { id: 'watch', name: '南境瞭望台', ...MEADOW_SITES.watch, kind: 'vista', description: '草原南端的舊哨站，守望群山間的道路。' },
];
/** Vista beacons stand beside their viewpoint; stage hosts stand exactly where the city plan puts them.
 * Rendering, guidance and interaction share these. */
export const REGION_INTERACTION_PLACES: readonly RegionPlace[] = REGION_PLACES.map(place => place.kind === 'expedition' ? place : {
  ...place,
  x: place.x + (place.id === 'ridge' ? 0 : -1.4),
  z: place.z + (place.id === 'ridge' || place.id === 'signal' ? 1.4 : 0),
});
/** The parlor is entered by its door, so it has no beacon and counts for no record: it is only on the maps. */
const PARLOR_PLACE: RegionPlace = { ...CITY_MARKERS.filter(m => m.id === 'parlor').map(({ name, x, z }) => ({ name, x, z }))[0], id: 'parlor', kind: 'parlor', description: '南門街上的台灣麻將館。想歇腳或打一圈，推門進去就好。' };
/** Like the parlor, the post office is served at its door and is only on the maps. */
const POST_PLACE: RegionPlace = { id: 'post', name: POST_OFFICE_NAME, x: POST_OFFICE.x, z: POST_OFFICE.z, kind: 'post', description: '南門街坡頂的轉角郵局，再往前就是白塔廣場。在櫃台領信，送到城裡的人家，送得越順郵資越多。' };
/** The island railway's stations, by the foot of their stairs. */
const STATION_PLACES: readonly RegionPlace[] = STATIONS.map(station => ({ id: `station-${station.id}` as const, name: `${station.name}站`, ...stationFoot(station), kind: 'station', description: '環島線的高架車站。從樓梯上月台，內回與外回的列車各停一側，門開了就能上車。' }));
/** The museum is entered by its door too. */
const GALLERY_PLACE: RegionPlace = { id: 'gallery', name: GALLERY_NAME, x: GALLERY_ENTRANCE.x, z: GALLERY_ENTRANCE.z, kind: 'gallery', description: '進南門後右手邊的小型收藏館。跟櫃台的館員說一聲，就能到地下藏品廊幫忙巡檢，找出和原本不一樣的地方。' };
/** What the maps show and can track. */
export const REGION_MAP_PLACES: readonly RegionPlace[] = [...REGION_PLACES, PARLOR_PLACE, POST_PLACE, GALLERY_PLACE, ...STATION_PLACES];
/** Where guidance to a tracked place leads. */
export const REGION_TARGETS: readonly RegionPlace[] = [...REGION_INTERACTION_PLACES, PARLOR_PLACE, POST_PLACE, GALLERY_PLACE, ...STATION_PLACES];
/** Every branch connects to the main southern road. */
export const REGION_TRAILS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, REGION_TOWN_EDGE_Z], [0, -82], [0, -118], [18, -145], [64, -170], [62, -208], [50, -250]],
  [[0, -82], [30, -85], [65, -92], [105, -85]],
  [[0, -118], [-28, -145], [-45, -170], [-65, -180]],
];
/**
 * Walking height at a point. City surfaces stack (the aqueduct over the valley), so anything that asks
 * about a moving player passes their height as `ceiling`; places omit it and get the top surface.
 */
export function regionHeight(x: number, z: number, ceiling = Infinity): number {
  if (onContinent(x, z)) return continentHeight(x, z);
  if (z < REGION_TOWN_EDGE_Z) return onJetty(x, z) && ceiling >= JETTY_DECK_Y - .5 ? Math.max(JETTY_DECK_Y, meadowHeight(x, z)) : meadowHeight(x, z);
  return citySurfaceHeight(x, z, ceiling) ?? cityTerrainHeight(x, z);
}
export function regionPathDistance(x: number, z: number): number {
  let closest = Infinity;
  for (const trail of REGION_TRAILS) for (let i = 1; i < trail.length; i++) {
    const [ax, az] = trail[i - 1], [bx, bz] = trail[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    closest = Math.min(closest, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return closest;
}
/** False in the sea, below the world or off the map. */
export function isRegionPositionSafe({ x, y, z }: { x: number; y: number; z: number }): boolean {
  if (onContinent(x, z)) return [x, y, z].every(Number.isFinite) && y >= -3 && y <= 400;
  if (z >= REGION_TOWN_EDGE_Z) return !outsideCity(x, y, z);
  return [x, y, z].every(Number.isFinite) && y >= -3 && y <= 200 && x >= MEADOW_BOUNDS.minX && x <= MEADOW_BOUNDS.maxX && z >= MEADOW_BOUNDS.minZ;
}
/** `y` is the player's height: it tells the aqueduct from the valley below it. */
export function regionLocation(x: number, y: number, z: number): string {
  if (onContinent(x, z)) return continentLocation(x, z);
  if (z >= REGION_TOWN_EDGE_Z) return cityLocation(x, y, z);
  if (x < -38) return '潮音海岸 · TIDAL COAST';
  if (x > 82 && z > -140) return '西風山脊 · WESTWIND RIDGE';
  if (z < -218) return '南境丘陵 · SOUTHERN WATCH';
  if (x > 38 && z < -145) return '裂谷遺跡 · RIFT RUINS';
  return '白宮草原 · PALACE MEADOW';
}
