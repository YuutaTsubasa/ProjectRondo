import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/loaders/glTF';
import { STAGE_HOST_MODELS } from '../region/stageHost';
import { createLegPlanter, refresh, type FootGround } from '../babylon/legIk';

/** Bones a pose moves, each about the body's left-right axis. */
const BONES = ['L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Upperarm', 'R_Upperarm', 'L_Forearm', 'R_Forearm', 'Spine01'] as const;
export type Bone = (typeof BONES)[number];
export interface FolkModel { readonly container: AssetContainer; readonly height: number }

/** The stage hosts' two models, the blue man and the teal woman, loaded for posing. */
export async function loadFolkModels(scene: Scene): Promise<FolkModel[]> {
  return Promise.all((['blue', 'teal'] as const).map(async uniform => {
    const container = await LoadAssetContainerAsync(STAGE_HOST_MODELS[uniform].url, scene);
    // As on the hosts: a warm glow of the texture's own colours keeps the skin from turning grey.
    for (const material of container.materials) if (material instanceof PBRMaterial) {
      material.environmentIntensity = .06; material.directIntensity = 1.4; material.specularIntensity = .2;
      material.emissiveTexture = material.albedoTexture; material.emissiveColor = new Color3(.4, .26, .18);
    }
    return { container, height: STAGE_HOST_MODELS[uniform].height };
  }));
}

/** Each bone's rotation at the idle's first frame. */
function idlePose(idle: AnimationGroup): Map<TransformNode, Quaternion> {
  const pose = new Map<TransformNode, Quaternion>();
  for (const { target, animation } of idle.targetedAnimations) {
    const first = animation.getKeys()[0]?.value;
    if (animation.targetProperty === 'rotationQuaternion' && first instanceof Quaternion && target instanceof TransformNode) pose.set(target, first.clone());
  }
  return pose;
}

export interface FolkFigure {
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly height: number;
  /** Stands at a point facing `yaw` (atan2 of the facing's x and z), `scale` times the model's own height. */
  place(x: number, y: number, z: number, yaw: number, scale?: number): void;
  /** Plays the model's own idle. */
  stand(): void;
  /** Sets a bone to its rest pose turned `angle` about the body's left-right axis; stops the idle. */
  bend(bone: Bone, angle: number): void;
  /** A stride, `phase` in radians. */
  walk(phase: number, reach?: number): void;
  /** Sits, `amount` of the way down from standing straight: 1 is seated on a seat 0.56 high. */
  sit(amount?: number): void;
  /**
   * After a stand or walk pose: moves each foot onto `ground`, the pose having stood it on `floor`.
   * A `weight` of 0 asks no ground and only puts back the pose an earlier plant changed.
   */
  plant(ground: FootGround, floor: number, weight?: number): void;
  show(on: boolean): void;
  /** How much of the figure is seen, 0 to 1, as it passes through a doorway. */
  fade(seen: number): void;
}

/** One posable copy of a model, hidden until shown. */
export function createFolkFigure(scene: Scene, model: FolkModel, name: string): FolkFigure {
  const prefix = name + '-', { rootNodes, animationGroups: [idle] } = model.container.instantiateModelsToScene(n => prefix + n);
  const root = new TransformNode(name, scene);
  for (const node of rootNodes) node.parent = root;
  const all = root.getDescendants(false), find = (n: string) => all.find(node => node.name === prefix + n) as TransformNode;
  const nodes = Object.fromEntries(BONES.map(b => [b, find(b)])) as Record<Bone, TransformNode>;
  // Stand in the idle's first pose, then find each bone's left-right axis in its parent's frame.
  idle.stop();
  for (const [node, rotation] of idlePose(idle)) node.rotationQuaternion = rotation.clone();
  for (const node of [root, ...all]) node.computeWorldMatrix(true);
  const base = {} as Record<Bone, Quaternion>, axis = {} as Record<Bone, Vector3>;
  for (const b of BONES) {
    const node = nodes[b], parent = node.parent as TransformNode;
    node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);
    base[b] = node.rotationQuaternion.clone();
    // The models face +X, so the body's left-right axis is Z.
    axis[b] = Vector3.Forward(true).applyRotationQuaternion(Quaternion.Inverse(parent.absoluteRotationQuaternion)).normalize();
  }
  // How high the lower ankle stands above the soles in that pose, in the model's own units.
  const ankles = (['L', 'R'] as const).map(side => find(`${side}_Foot`));
  const restAnkle = Math.min(...ankles.map(a => a.getAbsolutePosition().y)) - root.position.y;
  const meshes = root.getChildMeshes().filter(m => m.getTotalVertices() > 0);
  for (const mesh of meshes) mesh.isPickable = false;
  root.setEnabled(false);
  let idling = false, shown = 1;
  const solid = meshes.map(mesh => mesh.material as PBRMaterial), see: PBRMaterial[] = [];
  const facing = new Vector3(1, 0, 0);
  const planter = createLegPlanter(root, (['L', 'R'] as const).map((side, i) => ({ hip: nodes[`${side}_Thigh`], knee: nodes[`${side}_Calf`], ankle: ankles[i] })), { maxDrop: .3, maxStep: .5 });
  const turn = new Quaternion();
  const still = () => { if (idling) { idling = false; idle.pause(); } };
  const figure: FolkFigure = {
    root, meshes, height: model.height,
    place(x, y, z, yaw, scale = 1) { root.position.set(x, y, z); root.rotation.y = Math.atan2(-Math.cos(yaw), Math.sin(yaw)); root.scaling.setAll(model.height * scale); facing.set(Math.sin(yaw), 0, Math.cos(yaw)); },
    stand() { if (!idling) { idling = true; idle.play(true); } },
    bend(bone, angle) { still(); Quaternion.RotationAxisToRef(axis[bone], angle, turn); turn.multiplyToRef(base[bone], nodes[bone].rotationQuaternion!); },
    walk(phase, reach = 1) {
      // A positive bend swings a limb back. The left thigh swings forward while c > 0, so that is when its knee
      // folds to lift the foot; each arm swings against the leg on its own side.
      const s = Math.sin(phase), c = Math.cos(phase);
      figure.bend('L_Thigh', -.55 * reach * s); figure.bend('R_Thigh', .55 * reach * s);
      figure.bend('L_Calf', .75 * reach * Math.max(0, c) + .08); figure.bend('R_Calf', .75 * reach * Math.max(0, -c) + .08);
      figure.bend('L_Upperarm', .32 * reach * s); figure.bend('R_Upperarm', -.32 * reach * s);
      figure.bend('L_Forearm', .3); figure.bend('R_Forearm', .3); figure.bend('Spine01', 0);
      // Legs apart lift both feet off the floor; lower the body until the lower foot stands on it.
      const lowest = Math.min(...ankles.map(a => { refresh(a); return a.getAbsolutePosition().y; }));
      root.position.y += root.position.y + restAnkle * root.scaling.y - lowest;
    },
    sit(amount = 1) {
      // Partway down, the hips go back over the seat while the knees bend, and the body leans forward to balance.
      const k = amount;
      for (const side of ['L', 'R'] as const) { figure.bend(`${side}_Thigh`, -1.45 * k); figure.bend(`${side}_Calf`, 1.5 * k); figure.bend(`${side}_Upperarm`, .25 * k); figure.bend(`${side}_Forearm`, .5 * k); }
      figure.bend('Spine01', -.35 * Math.sin(k * Math.PI));
      root.position.y += (.56 - .58 * root.scaling.y) * k;
    },
    plant(ground, floor, weight = 1) { planter.plant(floor, ground, facing, weight); },
    show(on) {
      root.setEnabled(on); if (!on && idling) { idling = false; idle.stop(); }
      // Each mesh's material made see-through, with a depth pre-pass so the far arm does not show through the body.
      // One made when a fade begins is not ready until the fade is over, and the figure is not drawn meanwhile;
      // one compiled for the hidden figure is never drawn. So each figure makes its own once it is first out.
      if (on && !see.length) meshes.forEach((mesh, i) => {
        const twin = see[i] = solid[i].clone(`${solid[i].name}-${name}-fade`);
        twin.transparencyMode = PBRMaterial.MATERIAL_ALPHABLEND; twin.needDepthPrePass = true;
        twin.forceCompilation(mesh);
      });
    },
    fade(seen) {
      if (seen === shown) return;
      // The models' materials are opaque, and an opaque one darkens as it fades rather than going clear; while
      // fading, each mesh wears its see-through twin.
      if (seen < 1 !== shown < 1) meshes.forEach((mesh, i) => { mesh.material = seen < 1 ? see[i] ?? solid[i] : solid[i]; });
      shown = seen;
      for (const mesh of meshes) mesh.visibility = seen;
    },
  };
  return figure;
}
