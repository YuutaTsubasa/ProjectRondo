import type { Scene } from '@babylonjs/core/scene';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { advanceClock, createWorldClock, moonlit, skyAt, type Rgb, type SkyLight } from '../../domain/sky/dayCycle';
import { showOn } from '../../domain/sky/fireworksShow';
import { displayPreferences } from '../settings/displayPreferences';
import { createFireworks } from './fireworks';
import { createNightLights } from './nightLights';
import { skyState } from './skyState';
import { MOON, createStarDome } from './starDome';

/** The one clock of the world: it goes on from where it stood when the region is built again after a stage. */
const clock = createWorldClock();
/** Indoors the light is always the rooms' own, tuned by day. */
const INDOORS = 10;
/** Hours the light may lag behind the clock: a dusk is a hundred small steps, and a standing sky costs nothing. */
const STEP = .012;

/** Materials that are lights themselves, or stand in rooms the day does not reach. */
const OWN_LIGHT = /lantern|lamp|crystal|rail-car-light|rail-screen|inn-|parlor|gallery|glow|portal|marker|star|moon|firework/i;
/** Unlit materials that are only pale water in daylight. */
const PALE = /spray|foam|waterfall|overlook-fall/i;

export interface DaySky {
  /** Moves the day on by `dt` seconds. Call every frame. The windows of the trains shine at night, but not in the eyes of whoever is `riding`. */
  update(dt: number, indoors: boolean, riding: boolean): void;
  /** Holds the sky at midday, for the map. */
  holdDay(): void;
  /** The hour now shown. */
  readonly hour: number;
}

/**
 * Passes the day over a scene lit by applyClearDay: sun, moon, sky, clouds, sea, lamps and the evening's fireworks.
 * Build it last, when the scene's lights are balanced; what it finds is what midday looks like.
 */
export function createDaySky(scene: Scene, sun: DirectionalLight, lamps: readonly Vector3[], boom: (loudness: number) => void): DaySky {
  const state = skyState(scene), ambient = scene.getLightByName('ambient') as HemisphericLight;
  const dome = (scene.getMaterialByName('skyMat') as StandardMaterial).emissiveTexture as DynamicTexture, clouds = scene.getMaterialByName('cloudMat') as StandardMaterial;
  const noon = { sun: sun.direction.clone(), environment: scene.environmentIntensity, clouds: (clouds.emissiveTexture as Texture).level };
  const moon = MOON.scale(-1), stars = createStarDome(scene), lights = createNightLights(scene, lamps), fireworks = createFireworks(scene, boom);

  // The painted-in fill light of every material, as it is by day.
  const fills = new Map<Material, Color3>();
  let known = 0;
  const findFills = () => {
    if (scene.materials.length === known) return false;
    known = scene.materials.length;
    for (const material of scene.materials) {
      if (fills.has(material) || !(material instanceof StandardMaterial || material instanceof PBRMaterial) || OWN_LIGHT.test(material.name)) continue;
      if (material instanceof StandardMaterial && material.disableLighting && !PALE.test(material.name)) continue;
      const { r, g, b } = material.emissiveColor;
      // A new colour each time: several materials share one constant.
      if (r + g + b > 0) fills.set(material, material.emissiveColor.clone());
    }
    return true;
  };
  const paint = (light: SkyLight) => {
    const ctx = dome.getContext(), fill = ctx.createLinearGradient(0, 0, 0, 512), css = (c: Rgb) => `rgb(${c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`;
    const between = light.horizon.map((v, i) => v + (light.low[i] - v) * .4) as unknown as Rgb;
    for (const [at, colour] of [[0, light.horizon], [.5, light.horizon], [.54, between], [.62, light.low], [.78, light.high], [1, light.zenith]] as const) fill.addColorStop(at, css(colour));
    ctx.fillStyle = fill; ctx.fillRect(0, 0, 16, 512); dome.update();
  };
  const base = new Color3(), flash = new Color3();
  let shown = NaN, last: SkyLight | null = null;
  const show = (hour: number, fresh: boolean) => {
    const light = skyAt(hour), night = moonlit(hour);
    if (Math.abs(hour - shown) < STEP && !fresh) return;
    const same = light === last && !fresh && moonlit(shown) === night;
    shown = hour; last = light;
    if (same) return;
    sun.direction.copyFrom(night ? moon : noon.sun); sun.diffuse.set(...light.sun); sun.intensity = light.sunPower;
    base.set(...light.ambient); ambient.diffuse.copyFrom(base); ambient.groundColor.set(...light.ground); ambient.intensity = light.ambientPower;
    scene.ambientColor.set(...light.fill); scene.fogColor.set(...light.horizon); scene.environmentIntensity = noon.environment * (.25 + .75 * light.glow);
    for (const [material, day] of fills) (material as StandardMaterial).emissiveColor = day.scale(light.glow);
    clouds.emissiveColor.set(...light.clouds); (clouds.emissiveTexture as Texture).level = noon.clouds * light.cloudPower;
    state.sea = [...light.sea, Math.min(1, light.sunPower / 1.4)]; state.lamps = light.lamps;
    paint(light); stars.show(light.stars);
  };
  const panes = scene.getMaterialByName('rail-car-glass') as PBRMaterial | null, paneAlpha = panes?.alpha ?? 0;
  let choice = 'flow' as 'flow' | 'day' | 'dusk' | 'night', held = false, sinceLook = 0;
  scene.onDisposeObservable.addOnce(displayPreferences.subscribe(value => { choice = value.sky; }));
  findFills(); show(advanceClock(clock, 0, choice), true);
  return {
    get hour() { return shown; },
    holdDay() { held = true; show(INDOORS, true); },
    update(dt, indoors, riding) {
      const now = advanceClock(clock, dt, choice), hour = held || indoors ? INDOORS : now;
      let fresh = false;
      // Models go on arriving after the scene is up.
      if ((sinceLook += dt) > 1) { sinceLook = 0; fresh = findFills(); if (fresh) lights.adopt(); }
      show(hour, fresh);
      lights.update();
      if (panes) { const lit = riding ? 0 : state.lamps; panes.emissiveColor.set(1.1 * lit, .56 * lit, .2 * lit); panes.alpha = paneAlpha + .5 * lit; }
      fireworks.update(dt, !held && !indoors && showOn(now), flash);
      if (state.lamps > 0) ambient.diffuse.set(base.r + flash.r * .55, base.g + flash.g * .55, base.b + flash.b * .55);
    },
  };
}
