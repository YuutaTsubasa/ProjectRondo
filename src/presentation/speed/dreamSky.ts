import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';

/** Where a dream's sky meets its haze: a rosy lilac in place of the clear day's blue. */
const DREAM_HORIZON = '#ead8ea';
/** A dream of the city: a softer, warmer light, and a sky of rose and lilac whose haze swallows the distance. */
export function dressDreamDay(scene: Scene): void {
  scene.fogColor = Color3.FromHexString(DREAM_HORIZON);
  scene.fogDensity = .0022;
  const sky = scene.getMaterialByName('skyMat') as StandardMaterial, gradient = new DynamicTexture('dreamSky', { width: 16, height: 512 }, scene, false), paint = gradient.getContext();
  const fill = paint.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [[0, DREAM_HORIZON], [.5, DREAM_HORIZON], [.56, '#d9c6ee'], [.66, '#a9b4f0'], [.82, '#6f82dc'], [1, '#4a58b8']] as const) fill.addColorStop(at, color);
  paint.fillStyle = fill; paint.fillRect(0, 0, 16, 512); gradient.update();
  sky.emissiveTexture?.dispose(); sky.emissiveTexture = gradient; gradient.level = 1.1;
  const ambient = scene.getLightByName('ambient') as HemisphericLight, sun = scene.getLightByName('sun') as DirectionalLight;
  ambient.diffuse = new Color3(.98, .92, 1); ambient.groundColor = new Color3(.7, .6, .72);
  sun.diffuse = new Color3(1, .9, .82);
}
