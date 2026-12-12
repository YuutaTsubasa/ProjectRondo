import { describe, it, expect } from 'vitest';
import { step } from '../../../../src/domain/hub/character/characterMovement';
import { DEFAULT_CONFIG as C } from '../../../../src/domain/hub/character/movementConfig';
import { type MovementInput } from '../../../../src/domain/hub/character/movementInput';
import { IDLE, type CharacterMotion } from '../../../../src/domain/hub/character/characterMotion';
import { fromRaw } from '../../../../src/domain/kernel/normalizedPlanarDirection';
import { vec2, length } from '../../../../src/domain/math/vec2';
import { vec3 } from '../../../../src/domain/math/vec3';

const ahead = (dash: boolean, run = true): MovementInput => ({ direction: fromRaw(vec2(0, 1)), jumpRequested: false, runRequested: run, dashRequested: dash, homingTarget: null });
const speed = (m: CharacterMotion) => length(vec2(m.velocity.x, m.velocity.z));
const go = (motion: CharacterMotion, input: MovementInput, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) motion = step(motion, input, C, 1 / 60);
  return motion;
};
const running: CharacterMotion = { ...IDLE, velocity: vec3(0, 0, C.runSpeed), facing: { x: 0, y: 1 } };

describe('the overworld dash', () => {
  it('is three times the run, and builds up in under a second', () => {
    expect(C.dashSpeed).toBe(3 * C.runSpeed);
    expect(speed(go(running, ahead(true), .7))).toBeCloseTo(C.dashSpeed, 3);
  });
  it('eases back down to a run when let go, without stopping dead', () => {
    const dashing: CharacterMotion = { ...running, velocity: vec3(0, 0, C.dashSpeed) };
    const next = step(dashing, ahead(false), C, 1 / 60);
    expect(speed(next)).toBeLessThan(C.dashSpeed);
    expect(speed(next)).toBeGreaterThan(C.dashSpeed - 1);
    expect(speed(go(dashing, ahead(false), 2))).toBeCloseTo(C.runSpeed, 3);
  });
  it('leaves the run and the walk as they were when not asked for', () => {
    expect(speed(go(IDLE, ahead(false), 2))).toBeCloseTo(C.runSpeed, 3);
    expect(speed(go(IDLE, ahead(false, false), 2))).toBeCloseTo(C.maxSpeed, 3);
  });
});
