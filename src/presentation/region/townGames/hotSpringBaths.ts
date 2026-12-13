import type { TownGame, TownGameHost } from './townGame';

/** Placeholder: being built. */
export function createHotSpringInn(host: TownGameHost): TownGame {
  void host;
  return { id: 'hot-spring-inn', casters: [], receivers: [], view: null, centre: { x: 0, y: 0, z: 0 }, playing: false, start() { /* not built yet */ }, stop() { /* nothing */ }, suspend() { /* nothing */ }, update() { /* nothing */ } };
}
