import type { Scene } from '@babylonjs/core/scene';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { SIGNPOSTS } from '../../domain/continent/signposts';
import { regionHeight } from '../../domain/region/regionLayout';

const BOARD = { length: 2.6, height: .5 } as const;

/** Wooden signposts with a painted board per road, readable from both sides, the arrow end toward the road. */
export function createContinentSignposts(scene: Scene): void {
  const wood = new StandardMaterial('signpost-wood', scene);
  wood.diffuseColor = Color3.FromHexString('#7a5a3a'); wood.ambientColor = wood.diffuseColor; wood.specularColor = Color3.Black();
  const lettering = (text: string, arrowRight: boolean) => {
    const texture = new DynamicTexture(`sign-${text}-${arrowRight}`, { width: 640, height: 128 }, scene, true), ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#efe2c2'; ctx.fillRect(0, 0, 640, 128);
    // The plane shows its texture mirrored: draw it mirrored so it reads right.
    ctx.translate(640, 0); ctx.scale(-1, 1);
    ctx.fillStyle = '#3b2a1c'; ctx.font = 'bold 62px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; ctx.textBaseline = 'middle';
    ctx.textAlign = 'center'; ctx.fillText(arrowRight ? `${text} ▶` : `◀ ${text}`, 320, 68);
    texture.update(); texture.anisotropicFilteringLevel = 4;
    const material = new StandardMaterial(`sign-${text}-${arrowRight}`, scene);
    material.diffuseTexture = texture; material.emissiveColor = new Color3(.25, .25, .25); material.specularColor = Color3.Black();
    return material;
  };
  for (const [i, post] of SIGNPOSTS.entries()) {
    const ground = regionHeight(post.x, post.z), top = 1.9 + post.boards.length * .62;
    const pole = CreateCylinder(`signpost-${i}`, { height: top + .2, diameter: .22, tessellation: 8 }, scene);
    pole.position.set(post.x, ground + (top + .2) / 2, post.z); pole.material = wood; pole.isPickable = false;
    for (const [k, board] of post.boards.entries()) {
      const dx = board.toward[0] - post.x, dz = board.toward[1] - post.z, length = Math.hypot(dx, dz);
      // Local +X along the way it points: Babylon's yaw θ turns +X to (cos θ, -sin θ).
      const yaw = Math.atan2(-dz / length, dx / length), y = ground + top - .35 - k * .62;
      const plank = CreateBox(`signboard-${i}-${k}`, { width: BOARD.length, height: BOARD.height, depth: .08 }, scene);
      plank.position.set(post.x + dx / length * BOARD.length * .42, y, post.z + dz / length * BOARD.length * .42); plank.rotation.y = yaw; plank.material = wood; plank.isPickable = false;
      for (const side of [-1, 1]) {
        const face = CreatePlane(`signface-${i}-${k}-${side}`, { width: BOARD.length - .1, height: BOARD.height - .08 }, scene);
        face.parent = plank; face.position.z = side * .045; face.rotation.y = side < 0 ? 0 : Math.PI;
        // The board's pointing end (local +X) shows on the viewer's left from the front face and on the right from the back.
        face.material = lettering(board.text, side > 0); face.isPickable = false;
      }
    }
  }
}
