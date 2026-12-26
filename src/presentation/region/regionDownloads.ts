import { MANIFEST } from '../audio/manifest';
import { PLAYER_MODEL } from '../babylon/playerModel';
import { CITY_MODELS, STREET_PROPS } from '../city/cityDressing';
import { ICHIMOKU_MODEL } from '../parlor/ichimokuGen';
import { POST_PROPS } from '../town/postFrontage';
import { CONTINENT_MODELS } from './continentTowns';
import { STAGE_HOST_MODELS } from './stageHost';
import { GAME_PROPS } from './townGames/townGame';

/** The music the region plays. */
export const REGION_MUSIC = ['music.town', 'music.meadow', 'music.parlor'] as const;

/** Every model and track the region waits for, in the order createRegionScene asks for them. */
export function regionDownloads(): string[] {
  const prop = (kind: string) => `/continent/${kind}.glb`;
  return [...new Set([
    ...CITY_MODELS.map(kind => `/town/${kind}.glb`), ...STREET_PROPS.map(prop), prop('sailboat'), ...POST_PROPS.map(prop),
    ICHIMOKU_MODEL.url, STAGE_HOST_MODELS.blue.url, STAGE_HOST_MODELS.teal.url, PLAYER_MODEL.url,
    ...CONTINENT_MODELS.map(prop), ...REGION_MUSIC.flatMap(cue => MANIFEST[cue].files), ...GAME_PROPS.map(prop),
  ])];
}
