import type { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';

/** The horizon and the fog share this, so far things dissolve into the sky. */
const HORIZON = '#93cdff';
const CLOUDS = { width: 1536, height: 768 } as const;

/**
 * The white city's weather, after the title painting: deep blue overhead, sunlit cumulus over the
 * horizon, warm sun and blue shade. The city and the high-speed stages share it. Call after
 * createEnvironment, createClouds and createAtmosphere.
 */
export function applyClearDay(scene: Scene, sun: DirectionalLight): void {
  const ambient = scene.getLightByName('ambient') as HemisphericLight;
  // Over the sea, a little behind someone walking north into the city, so the fronts they see are lit.
  sun.intensity = 2.9; sun.diffuse = new Color3(1, .95, .84); sun.direction.z = .45; sun.position.z = -30;
  ambient.intensity = .58; ambient.diffuse = new Color3(.80, .90, 1); ambient.groundColor = new Color3(.52, .50, .47);
  scene.fogColor = Color3.FromHexString(HORIZON);

  // The domes hide whatever lies beyond them, and at their own 500 m the sea would end in a visible curve.
  for (const name of ['sky', 'clouds']) scene.getMeshByName(name)!.scaling.setAll(2.8);
  const sky = scene.getMaterialByName('skyMat') as StandardMaterial, gradient = new DynamicTexture('clearSky', { width: 16, height: 512 }, scene, false), paint = gradient.getContext();
  const fill = paint.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [[0, HORIZON], [.5, HORIZON], [.54, '#78bfff'], [.62, '#4ea3f5'], [.78, '#1c6fdc'], [1, '#0f4fb4']] as const) fill.addColorStop(at, color);
  paint.fillStyle = fill; paint.fillRect(0, 0, 16, 512); gradient.update();
  sky.emissiveTexture?.dispose(); sky.emissiveTexture = gradient; sky.emissiveColor = Color3.Black(); gradient.level = 1.15;

  // The sea under that sky: deep blue, with the sun on its ripples.
  for (const material of scene.materials) if (material.name === 'town-sea-material') { const sea = material as StandardMaterial; sea.diffuseColor = new Color3(.03, .20, .36); sea.emissiveColor = new Color3(.01, .07, .14); sea.specularColor = new Color3(.9, .85, .7); sea.specularPower = 90; if (sea.bumpTexture) sea.bumpTexture.level = .8; }

  const clouds = scene.getMaterialByName('cloudMat') as StandardMaterial, old = clouds.emissiveTexture, drawn = cloudTexture(scene);
  clouds.emissiveTexture = clouds.opacityTexture = drawn;
  // createClouds drifts its own texture; follow it.
  scene.onBeforeRenderObservable.add(() => { drawn.uOffset = (old as Texture).uOffset; });
}

/** Value noise that repeats across the dome's seam. */
function noise(x: number, y: number, period: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), tx = x - ix, ty = y - iy, u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
  const hash = (a: number, b: number) => { let h = Math.imul((a % period + period) % period + 71, 374761393) ^ Math.imul(b + 31, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v) + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
}
const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** Piled cumulus just above the horizon and thin streaks higher up. */
function cloudTexture(scene: Scene): DynamicTexture {
  const { width, height } = CLOUDS, texture = new DynamicTexture('clearClouds', { width, height }, scene, true), pixels = new ImageData(width, height);
  const billow = (u: number, rise: number) => {
    let sum = 0, weight = .5;
    for (let octave = 0, f = 22; octave < 5; octave++, f *= 2, weight /= 2) sum += noise(u * f, rise * f * .62, f) * weight;
    return sum;
  };
  for (let y = Math.floor(height * .5); y < height * .86; y++) for (let x = 0; x < width; x++) {
    const u = x / width, rise = (y / height - .5) / .5, i = (y * width + x) * 4;
    // Banks stand at different heights along the horizon, flat underneath.
    const top = .05 + .25 * noise(u * 9, 3, 9) ** 2.4, bank = clamp((rise - .01) / .025) * clamp((top - rise) / .1 + .25), body = billow(u, rise);
    const cumulus = clamp((body - .6 + bank * .3) * 11) * clamp(bank * 3);
    const streak = clamp((noise(u * 10 + rise * 3, rise * 26, 10) * .6 + noise(u * 40 + rise * 9, rise * 70, 40) * .4 - .6) * 3) * clamp((rise - .22) / .12) * clamp((.68 - rise) / .2) * .42;
    const alpha = Math.max(cumulus * .96, streak);
    if (alpha <= 0) continue;
    // Lit from above: compare with the density a little higher up.
    const lit = cumulus > streak ? clamp(.62 + (body - billow(u + .002, rise + .02)) * 3.4 + rise * .5) : 1;
    pixels.data.set([196 + 59 * lit, 216 + 39 * lit, 240 + 15 * lit, alpha * 255], i);
  }
  texture.getContext().putImageData(pixels, 0, 0);
  texture.update(true); texture.hasAlpha = true; texture.wrapU = Texture.WRAP_ADDRESSMODE; texture.wrapV = Texture.CLAMP_ADDRESSMODE;
  return texture;
}
