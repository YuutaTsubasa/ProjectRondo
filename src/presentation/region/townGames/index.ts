import type { TownGame, TownGameHost } from './townGame';
import { createFairyTennis } from './fairyTennisCourt';
import { createHotSpringInn } from './hotSpringBaths';
import { createSnowballFight } from './snowballYard';
import { createDesertBike } from './desertCircuit';

/** Every town's game, its arena built in its town. */
export function createTownGames(host: TownGameHost): TownGame[] {
  return [createFairyTennis(host), createHotSpringInn(host), createSnowballFight(host), createDesertBike(host)];
}
