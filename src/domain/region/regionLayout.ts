import type { CityStageId, ExtraStageId, OutdoorStageId } from '../stage/stageIds';
import { CITY_BOUNDS, CITY_MARKERS, cityLocation, citySurfaceHeight, cityTerrainHeight, outsideCity } from '../city/cityPlan';
import { FIELD_EDGE_Z, MEADOW_BOUNDS, MEADOW_SITES, meadowHeight } from './meadow';
import { JETTY_DECK_Y, onJetty } from '../fishing/jetty';
import { continentHeight, continentLocation, onContinent } from '../continent/continent';
import { POST_OFFICE, POST_OFFICE_NAME } from '../post/postOffice';

/** The city's southern edge: north of it is the city, south of it is the meadow. */
export const REGION_TOWN_EDGE_Z = FIELD_EDGE_Z;

export type RegionPlaceId = 'signal' | 'course' | 'palace' | 'homecoming' | 'ridge' | 'cove' | 'watch' | 'parlor' | 'post' | ExtraStageId;
export interface RegionPlace {
  readonly id: RegionPlaceId;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly kind: 'expedition' | 'vista' | 'parlor' | 'post';
  readonly description: string;
}
export const REGION_BOUNDS = { minX: CITY_BOUNDS.minX, maxX: CITY_BOUNDS.maxX, minZ: MEADOW_BOUNDS.minZ, maxZ: CITY_BOUNDS.maxZ } as const;
/** Outside the south gate, looking in. */
export const REGION_SPAWN = { x: 0, y: 1.3, z: -54 } as const;
export const REGION_SPAWN_FACING = { x: 0, z: 1 } as const;
/** On Tower Square, beside the skyway host. */
export const COURSE_RETURN = { x: -20.5, y: 7.3, z: 57 } as const;

const DESCRIPTIONS: Record<CityStageId, string> = {
  palace: '港口南端的碼頭邊，通向白色宮殿的古代引水道。',
  course: '白塔廣場東北角，通往王宮高塔間的空中迴廊。',
  'palace-1-2': '成員街坡道旁的內廊入口，借助懸浮核心穿越中庭。',
  'course-2': '港口北側的碼頭邊，練習錯列石橋與空中接力。',
  'course-3': '大階梯的第一個平台，沿高低露臺逐步往上。',
  'palace-1-3': '大階梯的第二個平台，通往高處露臺的維修路線。',
  'palace-1-4': '上城西側的環道旁，連通王宮的長拱橋。',
  'course-4': '引水橋上，以連續盾衝串接水晶。',
  'course-5': '王宮正門前，挑戰窄橋、守衛與天廊交織的王冠巡禮。',
  'palace-1-5': '王宮北側的露臺，通往空中花園的長程巡檢路線。',
  'town-1': '南碼頭與防波堤的交界，主關卡的入口：走進白城的幻境，穿過街巷與港灣、攀上崖壁，一路爬上主塔。',
};
/**
 * Outside the gate, beside the trails but clear of them, of the viewpoints, the court and the jetty: three
 * courses and the forest stages over the meadow and the hills, two courses along the beach above the sea.
 */
const OUTDOOR_STAGES: readonly (readonly [OutdoorStageId, string, number, number, string])[] = [
  ['course-2-1', '青草丘道', 8, -92, '南門外的大路旁，順著起伏的草原小路先把速度跑起來。'],
  ['course-2-2', '石環高原', 40, -92, '往西風山脊的小路邊，穿過一圈圈立石與會移動的石柱。'],
  ['course-2-3', '瞭望山脊', 70, -178, '裂谷遺跡北側，踩著彈簧登上山脊，再沿稜線滑軌衝下。'],
  ['course-2-4', '潮音海岸', -60, -118, '沙灘北端，沿著海灣的水晶星橋與滑軌一路繞過海岸。'],
  ['course-2-5', '燈塔斷崖', -63, -222, '沙灘南端的斷崖邊，草原最長的一條路，終點是燈塔。'],
  ['palace-2-1', '荊棘石階', -12, -140, '白石環南邊的林道入口，穿過荊棘叢生的石階。'],
  ['palace-2-2', '藤蔓渡台', 28, -162, '大路東側的樹林邊，搭上來回移動的藤蔓渡台。'],
  ['palace-2-3', '荊棘奔路', 75, -230, '南境瞭望台北邊的林間小路，一路奔過荊棘與守衛。'],
  ['palace-2-4', '樹冠升降', 130, -120, '西風山脊南坡的高處，乘著升降台爬上樹冠。'],
  ['palace-2-5', '聖林試煉', 8, -205, '草原南方的深林入口，串起整座聖林的長程試煉。'],
];
export const REGION_PLACES: readonly RegionPlace[] = [
  ...CITY_MARKERS.flatMap(({ id, name, x, z }): RegionPlace[] => id === 'parlor' || !(id in DESCRIPTIONS) ? [] : [{ id, name, x, z, kind: 'expedition', description: DESCRIPTIONS[id as CityStageId] }]),
  ...OUTDOOR_STAGES.map(([id, name, x, z, description]): RegionPlace => ({ id, name, x, z, kind: 'expedition', description })),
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
/** What the maps show and can track. */
export const REGION_MAP_PLACES: readonly RegionPlace[] = [...REGION_PLACES, PARLOR_PLACE, POST_PLACE];
/** Where guidance to a tracked place leads. */
export const REGION_TARGETS: readonly RegionPlace[] = [...REGION_INTERACTION_PLACES, PARLOR_PLACE, POST_PLACE];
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
