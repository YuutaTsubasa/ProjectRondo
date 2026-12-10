import type { Scene } from '@babylonjs/core/scene';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Layer } from '@babylonjs/core/Layers/layer';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import type { PalaceTheme } from '../../domain/palace/palaceStages';

/** Only the infinitely distant sky is an image; all palace silhouettes remain modeled geometry. */
export function createPalaceSky(scene: Scene, theme: PalaceTheme = 'white-palace') {
  if (theme === 'emerald-sanctuary') return createSanctuarySky(scene);
  const sky = new Layer('palaceCloudSky', '/palace/white_palace_sky.webp', scene, true, new Color4(.92,.96,1,1));
  sky.convertToLinearSpace = true;
  // Keep the gradient as a fallback until the image is available.
  const gradient = scene.getMeshByName('sky');
  sky.onBeforeRenderObservable.add(() => {
    if (sky.texture?.isReady()) gradient?.setEnabled(false);
    const aspect = scene.getEngine().getAspectRatio(scene.activeCamera!);
    const sourceAspect = 1920/1080;
    // Crop the texture rather than scaling both clip-space geometry and UVs.
    const texture = sky.texture as Texture;
    texture.uScale = Math.min(1, aspect / sourceAspect);
    texture.vScale = Math.min(1, sourceAspect / aspect);
    texture.uOffset = (1 - texture.uScale) / 2;
    texture.vOffset = (1 - texture.vScale) / 2;
  });
  scene.fogColor = Color3.FromHexString('#b4d5e8');
  return sky;
}

/** A soft forest sky painted in code: clear blue overhead, warm green-gold haze toward the canopy line. */
function createSanctuarySky(scene: Scene) {
  const texture = new DynamicTexture('sanctuarySkyGradient', { width: 8, height: 256 }, scene, false);
  const context = texture.getContext();
  const gradient = context.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#6fa9c9');
  gradient.addColorStop(.45, '#a9cfd6');
  gradient.addColorStop(.75, '#d7e6c4');
  gradient.addColorStop(1, '#c4d9a8');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 8, 256);
  texture.update();
  const sky = new Layer('sanctuarySky', null, scene, true);
  sky.texture = texture;
  sky.convertToLinearSpace = true;
  scene.getMeshByName('sky')?.setEnabled(false);
  scene.fogColor = Color3.FromHexString('#b7cfa9');
  return sky;
}
