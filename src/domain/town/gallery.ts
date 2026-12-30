import type { RegionPoint } from '../region/regionObjectives';
import { inParlor } from './mahjongParlor';

/**
 * 白石藏品館, a small museum of the White City's things, in the house right of the main street just inside the south gate.
 * Its front room has a desk; below it lies the gallery where the inspection game (domain/minigames/inspection.ts) is
 * played. Like the mahjong parlor, both rooms are built inside the region world, far from the city, so going in is a
 * short fade and a teleport.
 */
export const GALLERY_NAME = '白石藏品館';
/** The house's door point, as `cityDressing` reports it: just in front of the middle of its front. */
export const GALLERY_ENTRANCE = { id: 'gallery', x: 6.8, y: 2, z: -21.09 } as const;
/** Unit direction from the house front to the street, in X/Z: square to the lot's side from (9, -34) to (7, -8). */
export const GALLERY_FRONT = { x: -26 / Math.hypot(26, 2), z: -2 / Math.hypot(26, 2) } as const;
/** How far the door point stands out from the house's front. */
export const GALLERY_DOOR_GAP = .9;
export const GALLERY_RETURN = { x: GALLERY_ENTRANCE.x + GALLERY_FRONT.x * 2.4, y: GALLERY_ENTRANCE.y + 1.3, z: GALLERY_ENTRANCE.z + GALLERY_FRONT.z * 2.4 } as const;
/** Out into the street, so the camera has the open side behind it once the player turns. */
export const GALLERY_RETURN_FACING = { x: .3, z: .954 } as const;

const at = (origin: RegionPoint) => ({
  toRoom: (p: RegionPoint): RegionPoint => ({ x: p.x - origin.x, y: p.y - origin.y, z: p.z - origin.z }),
  toWorld: (p: RegionPoint): RegionPoint => ({ x: p.x + origin.x, y: p.y + origin.y, z: p.z + origin.z }),
});

/** The front room, in its own metres: the street door on -z, the desk towards the back. */
export const LOBBY_ORIGIN = { x: 1700, y: 0, z: -100 } as const;
export const LOBBY = { minX: -5, maxX: 5, minZ: -7, maxZ: 4.5, height: 4.2 } as const;
export const LOBBY_DESK = { x: 0, z: 1.7, width: 3.2, depth: .8 } as const;
/** The keeper stands behind the desk and faces the door. */
export const LOBBY_KEEPER = { x: 0, z: 2.75, yaw: Math.PI } as const;
const LOBBY_EXIT = { x: 0, z: -6.4 } as const;
export const { toRoom: toLobby, toWorld: fromLobby } = at(LOBBY_ORIGIN);
export const LOBBY_ARRIVAL = fromLobby({ x: 0, y: 1.3, z: -3.6 });
/** Back up from the gallery, in front of the desk. */
export const LOBBY_FROM_BELOW = fromLobby({ x: 0, y: 1.3, z: -.4 });
export const LOBBY_FACING = { x: 0, z: 1 } as const;

/**
 * The gallery below: a hall along z with a bent passage at either end. The two passages are the same shape, one
 * `LOOP` away from the other, and each looks the same turned half round. So a player in the middle of a passage,
 * where neither end can be seen, can be moved to the middle of the other without a sign of it, and the one hall
 * is every room of the walk:
 *
 *            ┌ F ───── (on to the next room)
 *            │hall│
 *   ───── E ┘
 */
export const CELLAR_ORIGIN = { x: 1700, y: 0, z: -30 } as const;
export const HALL = { halfWidth: 4, halfLength: 10, height: 4.6 } as const;
export const PASSAGE = { half: 1.8, height: 3.4, /** Length of each straight end. */ leg: 4, /** From one end's middle line to the other's. */ across: 12 } as const;
/** The middle of passage F; E's is its opposite. */
export const PASSAGE_MIDDLE = { x: PASSAGE.across / 2, z: HALL.halfLength + PASSAGE.leg + PASSAGE.half } as const;
export const LOOP = { x: PASSAGE.across, z: 2 * PASSAGE_MIDDLE.z } as const;
/** Where each passage's outer end is closed off, at ±z. */
export const CELLAR_END_Z = HALL.halfLength + 2 * PASSAGE.leg + 2 * PASSAGE.half;
export const { toRoom: toCellar, toWorld: fromCellar } = at(CELLAR_ORIGIN);
/** The walk begins at the foot of the stairs, in E's outer end. */
export const CELLAR_ARRIVAL = fromCellar({ x: -PASSAGE.across, y: 1.3, z: -CELLAR_END_Z + 4.2 });
export const CELLAR_FACING = { x: 0, z: 1 } as const;

/** A room, with a step of its doorways to spare. */
const inside = (p: RegionPoint, minX: number, maxX: number, minZ: number, maxZ: number, height: number) =>
  p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ && p.y >= -1 && p.y <= height + 2;
export const inLobby = (world: RegionPoint): boolean => inside(toLobby(world), LOBBY.minX, LOBBY.maxX, LOBBY.minZ, LOBBY.maxZ, LOBBY.height);
export const inCellar = (world: RegionPoint): boolean => inside(toCellar(world), -PASSAGE.across - 3, PASSAGE.across + 3, -CELLAR_END_Z - 1, CELLAR_END_Z + 1, HALL.height);

export type LobbySpot = 'keeper' | 'exit';
/** What E does in the front room; `p` in its own metres. A jump high above a spot does not reach it. */
export function nearbyLobbySpot(p: RegionPoint): LobbySpot | undefined {
  if (![p.x, p.y, p.z].every(Number.isFinite) || Math.abs(p.y - 1.2) > 1.5) return;
  if (Math.abs(p.x) <= LOBBY_DESK.width / 2 + .8 && p.z >= LOBBY_DESK.z - 2.3) return 'keeper';
  if (Math.hypot(p.x - LOBBY_EXIT.x, p.z - LOBBY_EXIT.z) <= 1.6) return 'exit';
}
/** At the foot of the stairs, which lead back up to the desk; `p` in the gallery's metres. */
export const atStairs = (p: RegionPoint): boolean => p.x < -PASSAGE.across + PASSAGE.half + .2 && p.z < -CELLAR_END_Z + 2.6;

/** Which way a player leaves the hall for the next room: on through F, or back through E. */
export type Way = 'on' | 'back';
export interface Crossing { readonly way: Way; readonly to: RegionPoint; /** Half a turn, for a player who went back: they walk on through E the other way round. */ readonly turned: boolean }
/** Whether the player is in the hall itself, which they must have been before leaving it means anything. */
export const inHall = (p: RegionPoint): boolean => Math.abs(p.z) < HALL.halfLength;
/**
 * The middle of a passage, crossed: where to put the player so that they walk into the next room. `p` and the
 * answer are in the gallery's metres.
 */
export function crossing(p: RegionPoint): Crossing | null {
  if (p.z > HALL.halfLength && p.x > PASSAGE_MIDDLE.x) return { way: 'on', to: { x: p.x - LOOP.x, y: p.y, z: p.z - LOOP.z }, turned: false };
  if (p.z < -HALL.halfLength && p.x < -PASSAGE_MIDDLE.x) return { way: 'back', to: { x: -LOOP.x - p.x, y: p.y, z: -LOOP.z - p.z }, turned: true };
  return null;
}

export type Indoors = 'parlor' | 'lobby' | 'cellar';
/** The room of the region world a position is inside of, if any. All of them have their floor at y 0. */
export const indoorsAt = (p: RegionPoint): Indoors | undefined => p.x < 1600 ? undefined : inParlor(p) ? 'parlor' : inLobby(p) ? 'lobby' : inCellar(p) ? 'cellar' : undefined;
