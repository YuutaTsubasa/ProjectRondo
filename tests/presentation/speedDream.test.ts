import { describe, expect, it } from 'vitest';
import { circledTower, fitCircle } from '../../src/presentation/speed/speedScenery';
import { TOWN_SPEED_STAGES } from '../../src/domain/speed/townStages';
import { SPEED_STAGES } from '../../src/domain/speed/speedStages';

describe('the tower a stage climbs round', () => {
  it('finds the centre of part of a circle, which an average of its points would miss', () => {
    const arc = Array.from({ length: 40 }, (_, i) => { const a = i / 39 * 4.2; return { x: 5 + 24 * Math.sin(a), z: -3 + 24 * Math.cos(a) }; });
    const { x, z } = fitCircle(arc);
    expect(x).toBeCloseTo(5, 6); expect(z).toBeCloseTo(-3, 6);
  });
  it('stands inside the dream climb with room to spare, and the climb keeps one radius all the way up', () => {
    const stage = TOWN_SPEED_STAGES[0], tower = circledTower(stage)!, [from, to] = stage.circled!;
    expect(tower.radius).toBeGreaterThan(23); expect(tower.radius).toBeLessThan(25);
    for (let s = from; s <= to; s += 3) expect(Math.hypot(stage.at(s).x - tower.x, stage.at(s).z - tower.z), String(s)).toBeLessThan(tower.radius + .5);
    expect(tower.half).toBeGreaterThan(15);
  });
  it('still finds the great tower the crown course circles', () => {
    const crown = SPEED_STAGES.find(s => s.id === 'course-5')!;
    expect(circledTower(crown)!.radius).toBeGreaterThan(60);
  });
});
