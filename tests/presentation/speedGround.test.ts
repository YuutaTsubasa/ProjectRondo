import { describe, expect, it } from 'vitest';
import { OUTDOOR_SPEED_STAGES } from '../../src/domain/speed/speedStages';
import { GROUND_UNDER_ROAD, createSpeedGround } from '../../src/presentation/speed/speedGround';

describe.each(OUTDOOR_SPEED_STAGES.map(stage => [stage.id, stage] as const))('the ground of %s', (_, stage) => {
  const ground = createSpeedGround(stage), theme = stage.theme as 'meadow' | 'coast';

  // The ground follows the route sampled every 2 m, so it is checked on those samples.
  it('lies just under the road wherever there is road', () => {
    for (let s = 0; s <= stage.length; s += 2) {
      if (!stage.roadAt(s)) continue;
      const p = stage.at(s);
      expect(ground.height(p.x, p.z)).toBeCloseTo(p.y - GROUND_UNDER_ROAD[theme], 1);
    }
  });

  it('falls far enough away under every gap that missing a jump is a fall', () => {
    for (let s = 4; s <= stage.length - 4; s += 2) {
      // The ravine wall stands at the gap's edge, between one sample and the next.
      if (stage.roadAt(s - 4) || stage.roadAt(s) || stage.roadAt(s + 4)) continue;
      const p = stage.at(s);
      // The run counts a fall 25 m under the route; the ground must not catch the runner first.
      expect(ground.height(p.x, p.z)).toBeLessThan(p.y - 25);
    }
  });
});
