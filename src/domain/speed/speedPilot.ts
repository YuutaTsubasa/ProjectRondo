import { obstacleOffset } from './speedStage';
import { charging, homingTarget, type SpeedInput, type SpeedRun } from './speedRun';

/** Plays the stage by reading what is ahead. Used by the tests and by the preview's autopilot. */
export function pilot(run: SpeedRun, useBoost = true): SpeedInput {
  const { obstacles, rails, roads, targets, laneHalf, roadAt } = run.stage;
  const reach = (seconds: number, least: number) => Math.max(least, run.v * seconds);
  const within = (s: number, behind: number, ahead: number) => s > run.s - behind && s < run.s + ahead;
  const target = homingTarget(run), boost = useBoost && target === null && run.energy > (run.boosting ? 0 : .45);
  const input = { x: 0, y: 1, jump: false, attack: false, slide: false, boost };

  if (run.mode === 'rail') {
    const blocked = (d: number) => obstacles.some(o => o.kind === 'spike' && o.d === d && within(o.s, 1, reach(.8, 30)));
    const free = rails.filter(r => r.from === run.rail!.from && !blocked(r.d)).sort((a, b) => Math.abs(a.d - run.d) - Math.abs(b.d - run.d))[0];
    if (blocked(run.rail!.d) && free && !run.held.x && !run.hop) input.x = Math.sign(free.d - run.rail!.d);
    return input;
  }
  if (run.mode === 'air') input.jump = !roadAt(run.s) && target !== null && run.up < 8 && !run.held.jump;
  if (run.mode === 'ground') {
    const road = roadAt(run.s) ?? roads[0];
    // Rails take over by themselves at the end of their road.
    input.jump = obstacles.some(o => o.kind === 'low' && within(o.s, 0, reach(.22, 4))) || (road.to - run.s < reach(.06, 1.5) && !rails.some(r => within(r.from, 10, 10)));
    input.slide = obstacles.some(o => o.kind === 'high' && within(o.s, 1.5, reach(.3, 5)))
      || (!charging(run) && targets.some((t, i) => t.kind === 'guard' && !run.downTargets.has(i) && within(t.s, 0, reach(.4, 6)) && Math.abs(t.d - run.d) < 2.4));
  }
  const next = obstacles.find(o => o.kind === 'pillar' && within(o.s, 2, reach(1.1, 25)));
  let want = 0;
  if (next) {
    const row = obstacles.filter(o => o.s === next.s), arrive = run.time + Math.max(0, next.s - run.s) / Math.max(10, run.v), edge = laneHalf(run.s) - 1;
    const room = (d: number) => Math.min(...row.map(o => Math.abs(obstacleOffset(o, arrive) - d) - o.half));
    const lanes = Array.from({ length: 25 }, (_, i) => -edge + i * edge / 12).sort((a, b) => Math.abs(a - run.d) - Math.abs(b - run.d));
    want = lanes.find(d => room(d) > 1) ?? lanes.sort((a, b) => room(b) - room(a))[0];
  }
  const off = want - run.d;
  input.x = Math.abs(off) < .15 ? 0 : Math.max(-1, Math.min(1, off));
  return input;
}
