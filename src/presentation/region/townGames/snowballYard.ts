import type { TownGame, TownGameHost } from './townGame';

/** Placeholder: being built. */
export function createSnowballFight(host: TownGameHost): TownGame {
  void host;
  return { id: 'snowball-fight', casters: [], receivers: [], view: null, centre: { x: 0, y: 0, z: 0 }, playing: false, start() { /* not built yet */ }, stop() { /* nothing */ }, suspend() { /* nothing */ }, update() { /* nothing */ } };
}
