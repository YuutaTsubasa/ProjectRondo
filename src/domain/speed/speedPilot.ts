import { gateFoot, obstacleOffset, type Gate } from './speedStage';
import { SPEED, charging, homingTarget, type SpeedInput, type SpeedRun } from './speedRun';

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
  // Gates: beat a lock gate's guards on the way to it, and time a drop gate, waiting short of it when it would be down.
  const lock = run.stage.gates.find(g => g.kind === 'lock' && within(g.s, 0, 90) && g.guards.some(i => !run.downTargets.has(i)));
  if (lock && !next && run.mode === 'ground') {
    const left = lock.guards.filter(i => !run.downTargets.has(i)).map(i => targets[i]), ahead = left.filter(t => t.s > run.s - .5).sort((a, b) => a.s - b.s);
    if (ahead.length) want = ahead[0].d;
    else {
      // One was missed: back up to it and come down on it.
      const back = left.sort((a, b) => b.s - a.s)[0];
      Object.assign(input, { y: -1, boost: false, slide: false, jump: run.s - back.s < 4 });
      want = back.d;
    }
  }
  const drop = run.stage.gates.find(g => g.kind === 'drop' && within(g.s, -.6, reach(1.6, 40)));
  if (drop && run.mode === 'ground' && !(lock && lock.s < drop.s)) {
    input.boost = false;
    if (!passes(run, drop)) Object.assign(input, { y: run.v > 2 ? -1 : 0, jump: false });
  }
  const off = want - run.d;
  input.x = Math.abs(off) < .15 ? 0 : Math.max(-1, Math.min(1, off));
  return input;
}

/** Whether running on from here, without the boost, goes through the gate while it is up. */
function passes(run: SpeedRun, gate: Gate): boolean {
  const far = gate.s - .6 - run.s;
  let t = 0, v = Math.max(0, run.v), x = 0;
  while (x < far && t < 6) { v = v >= SPEED.run ? v : Math.min(SPEED.run, v + (v < 12 ? 32 : v < 24 ? 17 : 8) * .01); x += v * .01; t += .01; }
  const through = 1.4 / Math.max(5, v);
  return [-.06, 0, .5, 1, 1.4].every(k => gateFoot(gate, run.clock + t + through * k, run.downTargets) > SPEED.height + .15);
}
