import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';

/** A dream's light: its haze, its sky from the horizon up, and what the sun and the shade are tinted. */
interface DreamDay { readonly horizon: string; readonly density: number; readonly sky: readonly (readonly [at: number, color: string])[]; readonly ambient: Color3; readonly ground: Color3; readonly sun: Color3 }
function dress(scene: Scene, day: DreamDay): void {
  scene.fogColor = Color3.FromHexString(day.horizon);
  scene.fogDensity = day.density;
  const sky = scene.getMaterialByName('skyMat') as StandardMaterial, gradient = new DynamicTexture('dreamSky', { width: 16, height: 512 }, scene, false), paint = gradient.getContext();
  const fill = paint.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [[0, day.horizon], [.5, day.horizon], ...day.sky] as const) fill.addColorStop(at, color);
  paint.fillStyle = fill; paint.fillRect(0, 0, 16, 512); gradient.update();
  sky.emissiveTexture?.dispose(); sky.emissiveTexture = gradient; gradient.level = 1.1;
  const ambient = scene.getLightByName('ambient') as HemisphericLight, sun = scene.getLightByName('sun') as DirectionalLight;
  ambient.diffuse = day.ambient; ambient.groundColor = day.ground;
  sun.diffuse = day.sun;
}
/** A dream of the city: a softer, warmer light, and a sky of rose and lilac whose haze swallows the distance. */
export function dressDreamDay(scene: Scene): void {
  dress(scene, {
    horizon: '#ead8ea', density: .0022, sky: [[.56, '#d9c6ee'], [.66, '#a9b4f0'], [.82, '#6f82dc'], [1, '#4a58b8']],
    ambient: new Color3(.98, .92, 1), ground: new Color3(.7, .6, .72), sun: new Color3(1, .9, .82),
  });
}
/** A dream of the forest: morning mist the colour of new leaves, and gold light through it. */
export function dressForestDay(scene: Scene): void {
  dress(scene, {
    horizon: '#d6ead0', density: .003, sky: [[.56, '#bfe3cf'], [.66, '#8fcfcf'], [.82, '#5aa6c4'], [1, '#3a78a8']],
    ambient: new Color3(.94, 1, .9), ground: new Color3(.5, .62, .46), sun: new Color3(1, .93, .72),
  });
}
/** A dream of the volcano: the last of the evening, rose and amber low down and violet overhead. */
export function dressVolcanoDay(scene: Scene): void {
  dress(scene, {
    horizon: '#eebfa4', density: .0021, sky: [[.55, '#e79a8c'], [.64, '#b9789c'], [.8, '#6a5a9c'], [1, '#33366e']],
    ambient: new Color3(1, .9, .88), ground: new Color3(.74, .5, .44), sun: new Color3(1, .82, .62),
  });
}
