import { describe, expect, it } from 'vitest';
import { INN, WANTS, createInn, follower, frontGuest, innHud, innResult, innTarget, stepInn, stoveOf, suits, type InnState } from '../../../src/domain/minigames/hotSpringInn';

const DT = 1 / 60, SPEED = 6;
type Point = { x: number; z: number };
/** Where the knight stands to use each thing: inside the gate, south of a bath, south of its stove. */
const AT = {
  gate: { x: INN.gate.x + 1.1, z: INN.gate.z },
  bath: (i: number) => ({ x: INN.baths[i].x, z: INN.baths[i].z - INN.rimRadius - .6 }),
  stove: (i: number) => { const s = stoveOf(i); return { x: s.x, z: s.z - INN.stoveRadius - .6 }; },
};

/** Plays a whole day: `bot` says where the knight heads and whether it presses once it is there. */
function play(seed: number, bot: (s: InnState) => { to: Point; act: boolean } | null) {
  const s = createInn(seed), you = { x: AT.gate.x, z: AT.gate.z };
  let wait = 0;
  for (let t = 0; t < INN.seconds + 5 && !s.over; t += DT) {
    const plan = bot(s);
    let act = false;
    if (plan) {
      const dx = plan.to.x - you.x, dz = plan.to.z - you.z, d = Math.hypot(dx, dz), step = Math.min(d, SPEED * DT);
      if (d > 1e-6) { you.x += dx / d * step; you.z += dz / d * step; }
      // Presses at most every quarter second once there, as a player would.
      wait -= DT;
      if (d - step < .05 && plan.act && wait <= 0) { act = true; wait = .25; }
    }
    stepInn(s, { x: you.x, z: you.z, act }, DT);
  }
  return s;
}

/** Leads each guest to the empty bath nearest its wish, and keeps every occupied bath's fire fed. */
function innkeeper(s: InnState): { to: Point; act: boolean } | null {
  const mid = (w: number) => (WANTS[w].low + WANTS[w].high) / 2;
  const g = follower(s);
  // A bath with a guest in it that is cooling out of the guest's liking: stoke it, if a stoke will not overshoot.
  for (const [i, b] of s.baths.entries()) {
    const sat = s.guests.find(q => q.id === b.guest && (q.phase === 'soaking' || q.phase === 'entering'));
    if (sat && b.temp < WANTS[sat.want].low + .6 && b.temp + INN.stoke <= WANTS[sat.want].high) return { to: AT.stove(i), act: true };
  }
  if (g) {
    const free = s.baths.map((b, i) => ({ b, i })).filter(({ b }) => b.guest === null);
    if (!free.length) return { to: AT.gate, act: false };
    // Warm water can be stoked hotter but not cooled: prefer a bath at or below the wish.
    const best = free.sort((p, q) => cost(p.b.temp) - cost(q.b.temp))[0];
    function cost(t: number) { return t > WANTS[g!.want].high ? 20 + t - WANTS[g!.want].high : Math.abs(t - mid(g!.want)); }
    if (best.b.temp < WANTS[g.want].low && best.b.temp + INN.stoke <= WANTS[g.want].high + 1) return { to: AT.stove(best.i), act: true };
    // Too hot: wait by it while it cools.
    return { to: AT.bath(best.i), act: best.b.temp <= WANTS[g.want].high };
  }
  if (frontGuest(s) && s.baths.some(b => b.guest === null)) return { to: AT.gate, act: true };
  // Nothing to do: warm a cold empty bath for the next guest.
  const cold = s.baths.findIndex(b => b.guest === null && b.temp < 38);
  return cold >= 0 ? { to: AT.stove(cold), act: true } : { to: AT.gate, act: false };
}

describe('hot spring inn', () => {
  it('pays an idle knight nothing and grades it C', () => {
    const s = play(1, () => null);
    expect(s.over).toBe(true);
    expect(s.coins).toBe(0); expect(s.served).toBe(0); expect(s.lost).toBeGreaterThan(3);
    expect(innResult(s)?.grade).toBe('C');
  });

  it('pays a knight who leads guests to the baths and keeps the fires fed far more, and grades it higher', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = play(seed, innkeeper), result = innResult(s)!;
      expect(s.over).toBe(true);
      expect(s.served, `seed ${seed}`).toBeGreaterThanOrEqual(8);
      expect(s.happy, `seed ${seed}`).toBeGreaterThanOrEqual(s.served - 2);
      expect(result.score, `seed ${seed}`).toBeGreaterThan(200);
      expect(['S', 'A'], `seed ${seed}: ${result.score}`).toContain(result.grade);
    }
  });

  it('only acts within reach of a thing', () => {
    const s = createInn(7);
    for (let t = 0; t < .5; t += DT) stepInn(s, { x: 0, z: -6, act: false }, DT);
    // Too far from the gate: nobody follows; at the gate, the first in the queue does.
    stepInn(s, { x: INN.gate.x, z: INN.gate.z - 3, act: true }, DT);
    expect(follower(s)).toBeNull();
    expect(innTarget(s, INN.gate.x, INN.gate.z - 3)).toBeNull();
    stepInn(s, { ...AT.gate, act: true }, DT);
    expect(follower(s)).not.toBeNull();
    // A stove out of reach does nothing; within reach it heats its bath.
    const before = s.baths[0].temp, stove = stoveOf(0);
    stepInn(s, { x: stove.x, z: stove.z - INN.stoveRadius - INN.reach - .6, act: true }, DT);
    expect(s.baths[0].temp).toBeLessThan(before);
    stepInn(s, { ...AT.stove(0), act: true }, DT);
    expect(s.baths[0].temp).toBeGreaterThan(before + INN.stoke - .1);
    expect(s.baths[0].fire).toBeGreaterThan(.95);
    // A bath out of reach takes no guest; within reach the follower walks in.
    stepInn(s, { x: INN.baths[2].x, z: INN.baths[2].z - INN.rimRadius - INN.reach - .3, act: true }, DT);
    expect(s.baths[2].guest).toBeNull(); expect(follower(s)).not.toBeNull();
    stepInn(s, { ...AT.bath(2), act: true }, DT);
    expect(follower(s)).toBeNull();
    expect(s.baths[2].guest).not.toBeNull();
  });

  it('picks the nearest thing that can be used, and says why when nothing can', () => {
    const s = createInn(2);
    // At an empty bath with nobody following: a hint, and nothing changes.
    stepInn(s, { ...AT.bath(1), act: true }, DT);
    expect(s.baths[1].guest).toBeNull(); expect(s.events).toContain('deny'); expect(innHud(s).call).toBe('先到門口帶客人來');
    // Between a bath and its stove, the stove is nearer: it stokes.
    expect(innTarget(s, AT.stove(1).x, AT.stove(1).z)?.station).toEqual({ kind: 'stove', index: 1 });
  });

  it('cools the baths, faster with a guest in, and a seated guest pays when the soak is done', () => {
    const s = createInn(4), start = s.baths.map(b => b.temp);
    stepInn(s, { ...AT.gate, act: true }, DT);
    const g = follower(s)!;
    for (let t = 0; t < 3; t += DT) stepInn(s, { ...AT.bath(1), act: false }, DT);
    stepInn(s, { ...AT.bath(1), act: true }, DT);
    for (let t = 0; t < INN.soak + 3; t += DT) stepInn(s, { ...AT.gate, act: false }, DT);
    expect(s.baths[0].temp).toBeLessThan(start[0]);
    expect(start[0] - s.baths[0].temp).toBeLessThan(start[1] - s.baths[1].temp);
    expect(s.served).toBe(1); expect(s.coins).toBeGreaterThan(0);
    expect(s.guests.find(q => q.id === g.id)?.phase ?? 'gone').toMatch(/leaving|gone/);
    expect(suits(39, 1)).toBe(true);
  });
});
