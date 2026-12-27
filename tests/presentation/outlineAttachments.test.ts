import { expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { SceneComponentConstants } from '@babylonjs/core/sceneComponent';
import { drawOutlinesInColourOnly } from '../../src/presentation/babylon/outlineAttachments';

/** Renders one box and lists, in order, which targets were bound and when its outline was drawn. */
async function drawBox(outlined: boolean) {
  const engine = new NullEngine(), scene = new Scene(engine), calls: string[] = [];
  new FreeCamera('camera', new Vector3(0, 0, -5), scene);
  const box = CreateBox('box', {}, scene);
  box.material = new StandardMaterial('box', scene);
  box.renderOutline = outlined;
  await scene.whenReadyAsync();
  // NullEngine has no draw buffers, so stand in for the prepass renderer and its two mesh steps.
  const targets = { defaultRT: { enabled: false }, bindAttachmentsForEffect: () => calls.push('all'), restoreAttachments: () => calls.push('colour') };
  Object.defineProperty(scene, 'prePassRenderer', { value: targets });
  const owner = scene.getOutlineRenderer();
  scene._beforeRenderingMeshStage.registerStep(SceneComponentConstants.STEP_BEFORERENDERINGMESH_PREPASS, owner, targets.bindAttachmentsForEffect);
  scene._afterRenderingMeshStage.registerStep(SceneComponentConstants.STEP_AFTERRENDERINGMESH_PREPASS, owner, targets.restoreAttachments);
  vi.spyOn(owner, 'render').mockImplementation(() => { calls.push('outline'); });
  box.onAfterRenderObservable.add(() => calls.push('end'));
  drawOutlinesInColourOnly(scene);
  scene.render();
  scene.dispose(); engine.dispose();
  return calls;
}

it('draws an outline into the colour target alone, then binds every target for the mesh', async () => {
  expect(await drawBox(true)).toEqual(['all', 'colour', 'outline', 'all', 'colour', 'outline', 'end']);
});

it('leaves a mesh without an outline alone', async () => {
  expect(await drawBox(false)).toEqual(['all', 'colour', 'end']);
});
