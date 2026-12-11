import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';

/**
 * Feet that follow the ground. A clip or a procedural stride poses the legs for flat ground; on a
 * slope the uphill foot then sinks into it and the downhill one hangs in the air. After the pose is
 * set for the frame, each foot is moved up or down by the ground's rise under it (the pose's own lift
 * above the floor is kept, so a swinging foot still clears the ground), the body drops as far as the
 * lower foot needs, and a two-bone solve bends each leg to reach.
 */
export interface Leg { readonly hip: TransformNode; readonly knee: TransformNode; readonly ankle: TransformNode }
/** The surface height under (x, z) near `nearY`, or null when there is none to stand on. */
export type FootGround = (x: number, z: number, nearY: number) => number | null;

export interface LegPlantOptions {
  /** How far the body may drop to let the lower foot reach (world units). */
  readonly maxDrop: number;
  /** A foot's ground further than this above or below the body's floor is ignored (a wall, a ledge). */
  readonly maxStep: number;
}

const scratch = { inv: new Matrix(), a: new Vector3(), b: new Vector3(), c: new Vector3(), q: new Quaternion() };

/** Recomputes `node`'s world matrix and every ancestor's, top down, so positions read this frame's pose. */
export function refresh(node: TransformNode): void {
  const chain: TransformNode[] = [];
  for (let n: TransformNode | null = node; n; n = n.parent as TransformNode | null) chain.push(n);
  for (let i = chain.length - 1; i >= 0; i--) chain[i].computeWorldMatrix(true);
}

/**
 * Turns `node` about its own pivot so the world point `from` (carried by the node) ends up toward
 * `to`. Worked in the parent's space, so a parent's scale or mirroring needs no special case.
 */
export function aim(node: TransformNode, from: Vector3, to: Vector3): void {
  const parent = node.parent as TransformNode | null;
  const pivot = node.getAbsolutePosition();
  if (parent) parent.getWorldMatrix().invertToRef(scratch.inv); else scratch.inv.copyFrom(Matrix.IdentityReadOnly);
  const p = Vector3.TransformCoordinates(pivot, scratch.inv);
  const u = Vector3.TransformCoordinates(from, scratch.inv).subtractInPlace(p);
  const v = Vector3.TransformCoordinates(to, scratch.inv).subtractInPlace(p);
  if (u.lengthSquared() < 1e-12 || v.lengthSquared() < 1e-12) return;
  Quaternion.FromUnitVectorsToRef(u.normalize(), v.normalize(), scratch.q);
  node.rotationQuaternion ??= Quaternion.FromEulerVector(node.rotation);
  scratch.q.multiplyToRef(node.rotationQuaternion, node.rotationQuaternion);
  node.computeWorldMatrix(true);
}

/** `v` turned by `angle` about the unit axis `n` (right-handed, Rodrigues). */
function turn(v: Vector3, n: Vector3, angle: number): Vector3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  return v.scale(c).addInPlace(Vector3.Cross(n, v).scaleInPlace(s)).addInPlace(n.scale(Vector3.Dot(n, v) * (1 - c)));
}

/**
 * Bends the knee, then swings the hip, so the ankle reaches `target` (or as near as the leg allows).
 * `forward` is the way the knee bends when the leg starts out straight.
 */
export function reach(leg: Leg, target: Vector3, forward: Vector3): void {
  refresh(leg.ankle);
  const h = leg.hip.getAbsolutePosition().clone(), k = leg.knee.getAbsolutePosition().clone(), a = leg.ankle.getAbsolutePosition().clone();
  const upper = Vector3.Distance(h, k), lower = Vector3.Distance(k, a);
  if (upper < 1e-6 || lower < 1e-6) return;
  const d = Math.min(upper + lower - 1e-4, Math.max(Math.abs(upper - lower) + 1e-4, Vector3.Distance(h, target)));
  const toHip = h.subtract(k), toAnkle = a.subtract(k);
  const now = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(toHip, toAnkle) / (upper * lower))));
  const want = Math.acos(Math.min(1, Math.max(-1, (upper * upper + lower * lower - d * d) / (2 * upper * lower))));
  let axis = Vector3.Cross(toHip, toAnkle);
  // A straight leg has no bend plane yet: bend so the knee goes forward.
  if (axis.lengthSquared() < 1e-10 * upper * lower) axis = Vector3.Cross(forward, toHip);
  if (axis.lengthSquared() < 1e-12) return;
  axis.normalize();
  if (Math.abs(want - now) > 1e-5) aim(leg.knee, a, k.add(turn(toAnkle, axis, want - now)));
  refresh(leg.ankle);
  aim(leg.hip, leg.ankle.getAbsolutePosition().clone(), target);
  leg.knee.computeWorldMatrix(true); leg.ankle.computeWorldMatrix(true);
}

/**
 * Plants both feet for this frame. `floor` is the world height the pose treats as the ground;
 * `weight` fades the whole correction (0 in the air). Lowers `body` (the node the legs hang from
 * that may move) and returns how far it dropped, in world units.
 */
export function plantLegs(
  body: TransformNode, legs: readonly Leg[], floor: number, ground: FootGround, forward: Vector3,
  weight: number, options: LegPlantOptions,
): number {
  if (weight <= 0) return 0;
  const rises: number[] = [];
  for (const leg of legs) {
    refresh(leg.ankle);
    const a = leg.ankle.getAbsolutePosition();
    const g = ground(a.x, a.z, floor);
    rises.push(g === null || Math.abs(g - floor) > options.maxStep ? 0 : (g - floor) * weight);
  }
  const drop = Math.min(options.maxDrop, Math.max(0, -Math.min(...rises)));
  if (drop > 0) {
    const scale = (body.parent as TransformNode | null)?.absoluteScaling.y ?? 1;
    body.position.y -= drop / (scale || 1);
  }
  legs.forEach((leg, i) => {
    if (Math.abs(rises[i]) < 1e-4 && drop === 0) return;
    refresh(leg.ankle);
    const target = leg.ankle.getAbsolutePosition().clone();
    target.y += rises[i] + drop;
    reach(leg, target, forward);
  });
  return drop;
}

export interface LegPlanter {
  /** {@link plantLegs} for this frame's pose; returns the body's drop. */
  plant(floor: number, ground: FootGround, forward: Vector3, weight: number): number;
}

/**
 * {@link plantLegs} for a pose that may not be rewritten every frame. If nothing re-posed a hip or
 * knee since the last plant, its rotation goes back to the pose's own before planting again, so
 * corrections never pile up frame after frame. The body's height must be set every frame by its owner.
 */
export function createLegPlanter(body: TransformNode, legs: readonly Leg[], options: LegPlantOptions): LegPlanter {
  const joints = legs.flatMap(l => [l.hip, l.knee]);
  for (const j of joints) j.rotationQuaternion ??= Quaternion.FromEulerVector(j.rotation);
  const posed = joints.map(j => j.rotationQuaternion!.clone()), planted = joints.map(j => j.rotationQuaternion!.clone());
  return {
    plant(floor, ground, forward, weight) {
      joints.forEach((j, i) => {
        const q = j.rotationQuaternion!;
        if (q.equals(planted[i])) q.copyFrom(posed[i]); else posed[i].copyFrom(q);
      });
      const drop = plantLegs(body, legs, floor, ground, forward, weight, options);
      joints.forEach((j, i) => planted[i].copyFrom(j.rotationQuaternion!));
      return drop;
    },
  };
}
