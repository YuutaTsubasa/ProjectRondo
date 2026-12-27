import type { Scene } from '@babylonjs/core/scene';
import { SceneComponentConstants } from '@babylonjs/core/sceneComponent';
import '@babylonjs/core/Rendering/outlineRenderer';

/**
 * Lets mesh outlines draw while the prepass renderer is on.
 *
 * Babylon binds every prepass target (colour, depth, normal) for a mesh and only then draws its
 * outline, whose shader writes colour alone. WebGL2 refuses such a draw, so with ambient occlusion on
 * the knight had no outline and each outlined mesh logged a GL error per frame. This gives the outline
 * the colour target alone and hands all of them back for the mesh itself. Checked against Babylon
 * 9.21; the outline drawn after the mesh needs nothing, as Babylon restores the colour target first.
 */
export function drawOutlinesInColourOnly(scene: Scene): void {
  const stage = scene._beforeRenderingMeshStage, outline = SceneComponentConstants.STEP_BEFORERENDERINGMESH_OUTLINE;
  // A step has to name a component; the outline renderer is the one these belong to.
  const owner = scene.getOutlineRenderer();
  stage.registerStep(outline - .5, owner, mesh => {
    if (mesh.renderOutline) scene.prePassRenderer?.restoreAttachments();
  });
  stage.registerStep(outline + .5, owner, (mesh, subMesh, _batch, effect) => {
    if (mesh.renderOutline && effect) scene.prePassRenderer?.bindAttachmentsForEffect(effect, subMesh);
  });
}
