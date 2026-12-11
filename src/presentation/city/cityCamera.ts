import type { Scene } from '@babylonjs/core/scene';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';

const CAMERA_PADDING = .3, MIN_CAMERA_DISTANCE = .4;
/** Pulls the camera in front of anything solid between it and the player, while it is `following` them. */
export function keepCameraClear(scene: Scene, camera: TargetCamera, following = () => true): void {
  const engine = scene.getPhysicsEngine() as PhysicsEngine, hit = new PhysicsRaycastResult();
  scene.onBeforeRenderObservable.add(() => {
    if (!following()) return;
    const aim = camera.getTarget().clone(), offset = camera.position.subtract(aim), distance = offset.length();
    if (distance <= MIN_CAMERA_DISTANCE) return;
    engine.raycastToRef(aim, aim.add(offset.scale((distance + CAMERA_PADDING) / distance)), hit);
    if (!hit.hasHit) return;
    const clear = Math.max(MIN_CAMERA_DISTANCE, Vector3.Distance(aim, hit.hitPointWorld) - CAMERA_PADDING);
    if (clear < distance) { camera.position.copyFrom(aim.add(offset.scale(clear / distance))); camera.setTarget(aim); }
  });
}
