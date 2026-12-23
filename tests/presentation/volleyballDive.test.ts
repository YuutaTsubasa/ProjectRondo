import { describe, expect, it } from 'vitest';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NO_INPUT, createBeachMatch, stepMatch, type BeachMatch, type VolleyInput } from '../../src/domain/volleyball/beachMatch';
import { diveHeading, figureYaw, heroRotation } from '../../src/presentation/region/beachVolleyball';

/** A match in its rally, with `side` diving the way its own input points (forward = to the net, right = its right). */
function dive(side: 0 | 1, forward: number, right: number): BeachMatch {
  const m = createBeachMatch(11, 0);
  for (let i = 0; i < 400 && m.phase !== 'rally'; i++) stepMatch(m, [NO_INPUT, NO_INPUT]);
  const press: VolleyInput = { ...NO_INPUT, forward, right, hitPressed: true, hit: true };
  stepMatch(m, side === 0 ? [press, NO_INPUT] : [NO_INPUT, press]);
  expect(m.players[side].state).toBe('dive');
  return m;
}

const turn = (r: { x: number; y: number; z: number }, v: Vector3) => {
  const m = new Matrix();
  Quaternion.RotationYawPitchRoll(r.y, r.x, r.z).toRotationMatrix(m);
  return Vector3.TransformNormal(v, m);
};

// Player 0 faces north (+z); its right is -x. Player 1 faces south; its right is +x.
const cases: { side: 0 | 1; forward: number; right: number; world: [number, number]; name: string }[] = [
  { side: 0, forward: 0, right: -1, world: [1, 0], name: 'left' },
  { side: 0, forward: 0, right: 1, world: [-1, 0], name: 'right' },
  { side: 0, forward: 1, right: 0, world: [0, 1], name: 'forward' },
  { side: 0, forward: -1, right: 0, world: [0, -1], name: 'back' },
  { side: 1, forward: 0, right: -1, world: [-1, 0], name: 'left (far side)' },
  { side: 1, forward: 0, right: 1, world: [1, 0], name: 'right (far side)' },
];

describe('volleyball dive pose', () => {
  for (const c of cases) {
    it(`goes and leans ${c.name}`, () => {
      const p = dive(c.side, c.forward, c.right).players[c.side];
      const h = diveHeading(p)!;
      expect(h.x).toBeCloseTo(c.world[0]); expect(h.z).toBeCloseTo(c.world[1]);

      // The knight (model front is local -z): faces the dive, and its head leans out along it.
      const r = heroRotation(p), front = turn(r, new Vector3(0, 0, -1)), up = turn(r, new Vector3(0, 1, 0));
      expect(front.x * h.x + front.z * h.z).toBeGreaterThan(.4);
      expect(up.x * h.x + up.z * h.z).toBeGreaterThan(.8);

      // A townsperson (folkFigure: front is local +x, root yaw atan2(-cos, sin), dive lean -1.25 on z).
      const yaw = figureYaw(p), fr = { x: 0, y: Math.atan2(-Math.cos(yaw), Math.sin(yaw)), z: -1.25 };
      const fUp = turn(fr, new Vector3(0, 1, 0));
      expect(Math.sin(yaw) * h.x + Math.cos(yaw) * h.z).toBeCloseTo(1);
      expect(fUp.x * h.x + fUp.z * h.z).toBeGreaterThan(.8);
    });
  }

  it('faces the net when not diving', () => {
    const m = createBeachMatch(11, 0);
    expect(heroRotation(m.players[0])).toEqual({ x: 0, y: Math.PI, z: 0 });
    expect(figureYaw(m.players[0])).toBe(0);
    expect(figureYaw(m.players[1])).toBe(Math.PI);
  });
});
