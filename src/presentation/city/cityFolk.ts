import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/loaders/glTF';
import { createWalkGrid } from '../../domain/city/cityWalks';
import { createTownsfolk, type Home, type Walker } from '../../domain/city/townsfolk';
import { STAGE_HOST_MODELS } from '../region/stageHost';
import { cityObstacles, citySpots } from './cityDressing';

/** People further from the camera than this are not drawn; at most this many of each model are. */
const RANGE = 70, POOL = 16;
/** Bones the walk and the seat move, about the body's left-right axis. */
const BONES = ['L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Upperarm', 'R_Upperarm', 'L_Forearm', 'R_Forearm'] as const;
type Bone = (typeof BONES)[number];

interface Figure {
  readonly root: TransformNode; readonly idle: AnimationGroup; readonly meshes: AbstractMesh[];
  readonly nodes: Record<Bone, TransformNode>; readonly base: Record<Bone, Quaternion>; readonly axis: Record<Bone, Vector3>;
  walker: Walker | null; idling: boolean;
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

/** The city's residents, drawn from the stage hosts' two models; `homes` are the houses' front steps. */
export async function createCityFolk(scene: Scene, homes: readonly Home[]): Promise<{ meshes: AbstractMesh[]; update(dt: number): void }> {
  const grid = createWalkGrid(cityObstacles()), folk = createTownsfolk(grid, homes, citySpots());
  folk.warm(150);
  const containers = await Promise.all((['blue', 'teal'] as const).map(async uniform => {
    const container = await LoadAssetContainerAsync(STAGE_HOST_MODELS[uniform].url, scene);
    // As on the hosts: a warm glow of the texture's own colours keeps the skin from turning grey.
    for (const material of container.materials) if (material instanceof PBRMaterial) {
      material.environmentIntensity = .06; material.directIntensity = 1.4; material.specularIntensity = .2;
      material.emissiveTexture = material.albedoTexture; material.emissiveColor = new Color3(.4, .26, .18);
    }
    return { container, height: STAGE_HOST_MODELS[uniform].height };
  }));
  const meshes: AbstractMesh[] = [];
  const figures = containers.map(({ container, height }, look) => Array.from({ length: POOL }, (_, k): Figure & { height: number } => {
    const prefix = `folk-${look}-${k}-`, { rootNodes, animationGroups: [idle] } = container.instantiateModelsToScene(name => prefix + name);
    const root = new TransformNode(`city-folk-${look}-${k}`, scene);
    for (const node of rootNodes) node.parent = root;
    const all = root.getDescendants(false), find = (name: string) => all.find(n => n.name === prefix + name) as TransformNode;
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
      const toParent = Quaternion.Inverse(parent.absoluteRotationQuaternion);
      axis[b] = Vector3.Forward(true).applyRotationQuaternion(toParent).normalize();
    }
    const parts = root.getChildMeshes().filter(m => m.getTotalVertices() > 0);
    for (const mesh of parts) { mesh.isPickable = false; meshes.push(mesh); }
    root.setEnabled(false);
    return { root, idle, meshes: parts, nodes, base, axis, walker: null, idling: false, height };
  }));
  const turn = new Quaternion();
  const bend = (f: Figure, b: Bone, angle: number) => { Quaternion.RotationAxisToRef(f.axis[b], angle, turn); turn.multiplyToRef(f.base[b], f.nodes[b].rotationQuaternion!); };
  const pose = (f: Figure & { height: number }, w: Walker) => {
    f.root.position.set(w.x, w.y, w.z); f.root.rotation.y = Math.atan2(-Math.cos(w.yaw), Math.sin(w.yaw)); f.root.scaling.setAll(f.height * w.scale);
    if (w.pose === 'stand') { if (!f.idling) { f.idling = true; f.idle.play(true); } return; }
    if (f.idling) { f.idling = false; f.idle.pause(); }
    if (w.pose === 'sit') {
      for (const side of ['L', 'R'] as const) { bend(f, `${side}_Thigh`, 1.45); bend(f, `${side}_Calf`, -1.5); bend(f, `${side}_Upperarm`, .25); bend(f, `${side}_Forearm`, .5); }
      f.root.position.y += .56 - .58 * f.height * w.scale;
      return;
    }
    const s = Math.sin(w.stride), lift = Math.max(0, Math.cos(w.stride));
    bend(f, 'L_Thigh', .42 * s); bend(f, 'R_Thigh', -.42 * s);
    bend(f, 'L_Calf', -.75 * Math.max(0, -Math.cos(w.stride)) - .08); bend(f, 'R_Calf', -.75 * lift - .08);
    bend(f, 'L_Upperarm', -.32 * s); bend(f, 'R_Upperarm', .32 * s); bend(f, 'L_Forearm', .3); bend(f, 'R_Forearm', .3);
    f.root.position.y += Math.abs(Math.cos(w.stride)) * .025;
  };
  let sinceAssign = 1;
  return { meshes, update(dt) {
    folk.update(dt);
    const camera = scene.activeCamera;
    if (!camera) return;
    const eye = camera.globalPosition, range = RANGE * .8 / camera.fov;
    sinceAssign += dt;
    if (sinceAssign > .4) {
      sinceAssign = 0;
      // The nearest people in range get a figure; those who leave it give theirs up.
      const near = [...folk.walkers].map(w => ({ w, d: (w.x - eye.x) ** 2 + (w.y - eye.y) ** 2 + (w.z - eye.z) ** 2 })).filter(n => n.d < range * range).sort((a, b) => a.d - b.d);
      for (const [look, pool] of figures.entries()) {
        const wanted = new Set(near.filter(n => n.w.look === look).slice(0, POOL).map(n => n.w));
        for (const f of pool) if (f.walker && !wanted.has(f.walker)) { f.walker = null; f.root.setEnabled(false); if (f.idling) { f.idling = false; f.idle.stop(); } }
        const held = new Set(pool.map(f => f.walker));
        for (const w of wanted) if (!held.has(w)) { const free = pool.find(f => !f.walker); if (!free) break; free.walker = w; free.root.metadata = w; free.root.setEnabled(true); }
      }
    }
    for (const pool of figures) for (const f of pool) {
      if (!f.walker) continue;
      if (!folk.walkers.has(f.walker)) { f.walker = null; f.root.setEnabled(false); continue; }
      pose(f, f.walker);
    }
  } };
}
