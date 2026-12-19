import { gateFoot, obstacleOffset, type Gate } from './speedStage';
import { SPEED, charging, homingTarget, type SpeedInput, type SpeedRun } from './speedRun';

/** Plays the stage by reading what is ahead. Used by the tests and by the preview's autopilot. */
export function pilot(run: SpeedRun, useBoost = true): SpeedInput {
  const { obstacles, rails, roads, targets, laneHalf, roadAt } = run.stage;
  const reach = (seconds: number, least: number) => Math.max(least, run.v * seconds);
  const within = (s: number, behind: number, ahead: number) => s > run.s - behind && s < run.s + ahead;
  // It homes on guards and crystals, not on the springs and pads a homing dash can also take.
  const near = homingTarget(run), target = near !== null && near < targets.length ? near : null, boost = useBoost && !run.stage.side(run.s) && target === null && run.energy > (run.boosting ? 0 : .45);
  const input = { x: 0, y: 1, jump: false, attack: false, slide: false, boost };
  // A room is walked by whoever plays; the tests and the preview's autopilot skip it (`skipRoom`).
  if (run.room !== null) return { ...input, y: 0, boost: false };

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
  // Gates: beat a lock gate's guards on the way to it, and slide under a drop gate that will be down as it passes.
  const lock = run.stage.gates.find(g => g.kind === 'lock' && within(g.s, 0, 90) && g.guards.some(i => !run.downTargets.has(i)));
  // Before a closed gate, a boost started in the air (backing up over a missed guard) would only throw the knight at it.
  if (lock && run.mode !== 'ground') input.boost = false;
  if (lock && !next && run.mode === 'ground') {
    const left = lock.guards.filter(i => !run.downTargets.has(i)).map(i => targets[i]), ahead = left.filter(t => t.s > run.s - .5).sort((a, b) => a.s - b.s);
    if (ahead.length) {
      want = ahead[0].d;
      // Still backing up, with too little room yet to come at it fast enough to slide.
      if (ahead[0].s - run.s < 5 && run.v <= 0) Object.assign(input, { y: -1, boost: false, slide: false });
    } else {
      // One was missed: back up, jumping over it rather than into it, and come at it again with a slide.
      const back = left.sort((a, b) => b.s - a.s)[0];
      Object.assign(input, { y: -1, boost: false, slide: false, jump: run.s - back.s < 3 });
      want = back.d;
    }
  }
  const drop = run.stage.gates.find(g => g.kind === 'drop' && within(g.s, 1.5, reach(.35, 5)));
  if (drop && run.mode === 'ground' && !(lock && lock.s < drop.s) && !passes(run, drop)) Object.assign(input, { slide: true, jump: false });
  const off = want - run.d;
  input.x = Math.abs(off) < .15 ? 0 : Math.max(-1, Math.min(1, off));
  // Backing up goes no faster than it needs to, to come at a guard again.
  if (input.y < 0 && run.v < -12) input.y = 0;
  // Nor does it turn round in the air: it lands first.
  if (run.mode !== 'ground' && input.y * run.dir < 0) input.y = 0;
  // A boost goes the way the knight faces: not while it still has to turn round.
  if (input.y * run.dir <= 0) input.boost = false;
  // Everything above is along the route. Behind the knight the stick is read the way it faces; side-on, as the screen.
  if (run.stage.side(run.s)) input.x = 0;
  else { input.x *= run.dir; input.y *= run.dir; }
  return input;
}

/** Whether the knight, keeping its speed, goes through the gate while the gate is up. */
function passes(run: SpeedRun, gate: Gate): boolean {
  const v = Math.max(5, run.v), at = Math.max(0, gate.s - .6 - run.s) / v, through = 1.4 / v;
  return [-.06, 0, .5, 1, 1.4].every(k => gateFoot(gate, run.clock + at + through * k, run.downTargets) > SPEED.height + .15);
}
