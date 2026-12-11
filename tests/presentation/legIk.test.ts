import { afterEach, expect, it } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createLegPlanter, plantLegs, reach, type Leg } from '../../src/presentation/babylon/legIk';

const engines: NullEngine[] = [];
afterEach(() => { for (const e of engines.splice(0)) e.dispose(); });

/** A body with two legs, hips 1 m up, each thigh and shin .5 m, knees a little forward. */
function rig(setup?: (root: TransformNode) => void) {
  const engine = new NullEngine(); engines.push(engine);
  const scene = new Scene(engine);
  const root = new TransformNode('root', scene); setup?.(root);
  const body = new TransformNode('body', scene); body.parent = root;
  const legs: Leg[] = [-.12, .12].map((x, i) => {
    const hip = new TransformNode('hip' + i, scene); hip.parent = body; hip.position.set(x, 1, 0);
    const knee = new TransformNode('knee' + i, scene); knee.parent = hip; knee.position.set(0, -.5, .03);
    const ankle = new TransformNode('ankle' + i, scene); ankle.parent = knee; ankle.position.set(0, -.49, -.03);
    return { hip, knee, ankle };
  });
  root.computeWorldMatrix(true);
  for (const n of root.getDescendants(false) as TransformNode[]) n.computeWorldMatrix(true);
  return { root, body, legs };
}
const at = (n: TransformNode) => { n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); };

it('bends the leg so the ankle reaches a raised target', () => {
  const { legs } = rig(), [leg] = legs;
  const target = at(leg.ankle).add(new Vector3(0, .25, .05));
  reach(leg, target, new Vector3(0, 0, 1));
  expect(Vector3.Distance(at(leg.ankle), target)).toBeLessThan(1e-3);
  // The knee bends forward, the way it already bent, not backward.
  expect(at(leg.knee).z).toBeGreaterThan(at(leg.hip).z);
});

it('bends a straight leg forward', () => {
  const { legs } = rig(), [leg] = legs;
  leg.knee.position.set(0, -.5, 0); leg.ankle.position.set(0, -.5, 0);
  const target = at(leg.ankle).add(new Vector3(0, .3, 0));
  reach(leg, target, new Vector3(0, 0, 1));
  expect(Vector3.Distance(at(leg.ankle), target)).toBeLessThan(1e-3);
  expect(at(leg.knee).z).toBeGreaterThan(.05);
});

it('stops at full stretch toward a target out of reach', () => {
  const { legs } = rig(), [leg] = legs;
  reach(leg, at(leg.hip).add(new Vector3(0, -3, 0)), new Vector3(0, 0, 1));
  // Thigh .5009 + shin .4909: the whole leg, straight down.
  expect(at(leg.hip).y - at(leg.ankle).y).toBeCloseTo(.9918, 3);
});

it('works under a scaled, mirrored parent', () => {
  const { legs } = rig(root => { root.scaling.set(-1.7, 1.7, 1.7); root.position.set(4, 2, -3); root.rotation.y = .8; });
  const [leg] = legs, target = at(leg.ankle).add(new Vector3(.02, .3, 0));
  reach(leg, target, new Vector3(Math.sin(.8), 0, Math.cos(.8)));
  expect(Vector3.Distance(at(leg.ankle), target)).toBeLessThan(2e-3);
});

it('on a slope drops the body for the lower foot and lifts the upper one to the ground', () => {
  const { body, legs } = rig();
  // Ground rising toward +x: 0.3 m per metre.
  const slope = (x: number) => .3 * x;
  const before = legs.map(l => at(l.ankle));
  const drop = plantLegs(body, legs, 0, x => slope(x), new Vector3(0, 0, 1), 1, { maxDrop: .4, maxStep: .6 });
  const after = legs.map(l => at(l.ankle));
  expect(drop).toBeCloseTo(-slope(before[0].x), 3);
  for (let i = 0; i < 2; i++) expect(after[i].y - before[i].y).toBeCloseTo(slope(before[i].x), 2);
});

it('changes nothing in the air or on flat ground', () => {
  const { body, legs } = rig(), before = legs.map(l => at(l.ankle));
  expect(plantLegs(body, legs, 0, () => 0, new Vector3(0, 0, 1), 1, { maxDrop: .4, maxStep: .6 })).toBe(0);
  expect(plantLegs(body, legs, 0, () => .3, new Vector3(0, 0, 1), 0, { maxDrop: .4, maxStep: .6 })).toBe(0);
  legs.forEach((l, i) => expect(Vector3.Distance(at(l.ankle), before[i])).toBeLessThan(1e-6));
});

it('does not pile corrections up when nothing re-poses the legs between frames', () => {
  const { body, legs } = rig(), planter = createLegPlanter(body, legs, { maxDrop: .4, maxStep: .6 });
  const frame = () => { body.position.y = 0; planter.plant(0, x => .3 * x, new Vector3(0, 0, 1), 1); return legs.map(l => at(l.ankle)); };
  const first = frame(), again = frame(), third = frame();
  for (let i = 0; i < 2; i++) { expect(Vector3.Distance(again[i], first[i])).toBeLessThan(1e-5); expect(Vector3.Distance(third[i], first[i])).toBeLessThan(1e-5); }
});

it('puts the pose back without asking the ground once the weight drops to zero', () => {
  const { body, legs } = rig(), planter = createLegPlanter(body, legs, { maxDrop: .4, maxStep: .6 }), rest = legs.map(l => at(l.ankle));
  planter.plant(0, x => .3 * x, new Vector3(0, 0, 1), 1);
  expect(legs.some((l, i) => Vector3.Distance(at(l.ankle), rest[i]) > 1e-3)).toBe(true);
  let asked = 0;
  body.position.y = 0;
  planter.plant(0, () => { asked++; return 0; }, new Vector3(0, 0, 1), 0);
  expect(asked).toBe(0);
  legs.forEach((l, i) => expect(Vector3.Distance(at(l.ankle), rest[i])).toBeLessThan(1e-6));
});

it('ignores ground too far from the floor (a wall or a drop)', () => {
  const { body, legs } = rig(), before = legs.map(l => at(l.ankle));
  plantLegs(body, legs, 0, x => (x > 0 ? 2 : 0), new Vector3(0, 0, 1), 1, { maxDrop: .4, maxStep: .6 });
  legs.forEach((l, i) => expect(Vector3.Distance(at(l.ankle), before[i])).toBeLessThan(1e-6));
});
