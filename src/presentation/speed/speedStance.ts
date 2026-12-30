import type { Scene } from '@babylonjs/core/scene';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PLAYER_MODEL } from '../babylon/playerModel';

export type Stance = 'slide' | 'rail' | 'sit';
type Bone = keyof typeof PLAYER_MODEL.boneMap;
/** Where each limb points in the model's own frame: +X its left, +Y up, +Z ahead. Parents come first. */
const STANCES: Record<Stance, readonly (readonly [bone: Bone, child: Bone, x: number, y: number, z: number])[]> = {
  // The whole body already leans back, so a leg along -Y reaches ahead over the ground.
  slide: [
    ['leftUpperLeg', 'leftLowerLeg', .08, -1, .12], ['leftLowerLeg', 'leftFoot', .02, -1, .02], ['rightUpperLeg', 'rightLowerLeg', -.22, -.62, .75], ['rightLowerLeg', 'rightFoot', .12, -.8, -.6],
    ['leftUpperArm', 'leftLowerArm', .62, -.5, .6], ['leftLowerArm', 'leftHand', .1, -.1, 1], ['rightUpperArm', 'rightLowerArm', -.8, -.35, -.5], ['rightLowerArm', 'rightHand', -.7, -.1, -.7],
  ],
  rail: [
    ['leftUpperLeg', 'leftLowerLeg', .16, -.72, .68], ['leftLowerLeg', 'leftFoot', .02, -.96, -.28], ['rightUpperLeg', 'rightLowerLeg', -.2, -.95, .22], ['rightLowerLeg', 'rightFoot', -.02, -.7, -.71],
    ['leftUpperArm', 'leftLowerArm', .9, -.3, .3], ['leftLowerArm', 'leftHand', .85, .2, .45], ['rightUpperArm', 'rightLowerArm', -.9, -.25, -.3], ['rightLowerArm', 'rightHand', -.95, .15, -.2],
  ],
  sit: [
    ['leftUpperLeg', 'leftLowerLeg', .16, -.1, 1], ['leftLowerLeg', 'leftFoot', .02, -1, .06], ['rightUpperLeg', 'rightLowerLeg', -.16, -.1, 1], ['rightLowerLeg', 'rightFoot', -.02, -1, .06],
    ['leftUpperArm', 'leftLowerArm', .3, -.9, .22], ['leftLowerArm', 'leftHand', -.12, -.42, .9], ['rightUpperArm', 'rightLowerArm', -.3, -.9, .22], ['rightLowerArm', 'rightHand', .12, -.42, .9],
  ],
};
/** How far bent knees lower the body, in metres. */
export const STANCE_DROP: Record<Stance, number> = { slide: .12, rail: .15, sit: .42 };
const EASE = 14;

/** Poses the imported clips lack. Runs after the knight's animation, over whatever clip is playing. */
export function createSpeedStance(scene: Scene, player: TransformNode, current: () => Stance | null) {
  const nodes = player.getChildTransformNodes(false), bone = (key: Bone) => { const found = nodes.find(node => node.name === PLAYER_MODEL.boneMap[key]); if (!found) throw new Error(`Stance requires joint ${key}`); return found; };
  const limbs = Object.fromEntries(Object.entries(STANCES).map(([stance, rows]) => [stance, rows.map(([from, to, x, y, z]) => ({ node: bone(from), child: bone(to), aim: new Vector3(x, y, z).normalize() }))])) as Record<Stance, { node: TransformNode; child: TransformNode; aim: Vector3 }[]>;
  const model = nodes.find(node => node.rotationQuaternion && node.parent === player);
  if (!model) throw new Error('Stance requires the knight model');
  const moved = new Map<TransformNode, Quaternion>(), weights: Record<Stance, number> = { slide: 0, rail: 0, sit: 0 }, turn = new Quaternion();
  const restore = () => { for (const [node, rotation] of moved) node.rotationQuaternion!.copyFrom(rotation); moved.clear(); };
  // Babylon blends from what it finds on the bones, so they get their own pose back first.
  const before = scene.onBeforeAnimationsObservable.add(restore);
  const observer = scene.onBeforeRenderObservable.add(() => {
    restore();
    const stance = current(), step = 1 - Math.exp(-EASE * Math.min(.05, scene.getEngine().getDeltaTime() / 1000));
    for (const key of ['slide', 'rail', 'sit'] as const) {
      weights[key] += (Number(stance === key) - weights[key]) * step;
      if (weights[key] < .01) continue;
      model.computeWorldMatrix(true);
      for (const { node, child, aim } of limbs[key]) {
        const parent = node.parent as TransformNode;
        parent.computeWorldMatrix(true); node.computeWorldMatrix(true); child.computeWorldMatrix(true);
        // The shortest turn keeps each bone's roll, and the armour on it.
        const from = child.absolutePosition.subtract(node.absolutePosition).normalize(), to = Vector3.TransformNormal(aim, model.getWorldMatrix()).normalize();
        Quaternion.FromUnitVectorsToRef(from, to, turn);
        node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);
        if (!moved.has(node)) moved.set(node, node.rotationQuaternion.clone());
        const target = parent.absoluteRotationQuaternion.conjugate().multiply(turn.multiply(node.absoluteRotationQuaternion));
        Quaternion.SlerpToRef(node.rotationQuaternion, target, weights[key], node.rotationQuaternion);
        for (const below of [node, ...node.getChildTransformNodes(false)]) below.computeWorldMatrix(true);
      }
    }
  });
  return {
    /** Metres to lower the body by right now. */
    drop: () => weights.slide * STANCE_DROP.slide + weights.rail * STANCE_DROP.rail + weights.sit * STANCE_DROP.sit,
    dispose() { restore(); scene.onBeforeAnimationsObservable.remove(before); scene.onBeforeRenderObservable.remove(observer); },
  };
}
