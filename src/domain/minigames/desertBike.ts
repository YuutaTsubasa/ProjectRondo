import { rng, type MinigameRules } from './minigame';

/**
 * 沙漠機車: a race of four bikes down three dune lanes to the oasis gate. Throttle on, steer between lanes round
 * cacti and rocks, hit the boost strips and take the ramps, which carry you over anything.
 */
export const BIKE = {
  length: 2600, lanes: 3, top: 42, accel: 16, brake: 30, crash: 9, crashTime: .9, boost: 14, boostTime: 1.6, air: .75,
  laneTime: .16, rivals: [[34.5, .4], [36.5, .7], [38.2, .2]] as const, par: 66,
} as const;
export type Thing = { kind: 'cactus' | 'rock' | 'boost' | 'ramp'; lane: number; at: number; used?: boolean };
export interface Bike { at: number; speed: number; lane: number; from: number; shift: number; crashed: number; boosted: number; air: number }
export interface BikeState {
  time: number; countdown: number; you: Bike; rivals: { at: number; speed: number; lane: number; finished: number | null }[];
  things: Thing[]; finished: number | null; place: number; crashes: number; held: boolean;
  random: () => number;
}

/** The course, the same for a seed: a hazard every few dozen metres, never closing all three lanes. */
export function layCourse(random: () => number): Thing[] {
  const things: Thing[] = [];
  for (let at = 120; at < BIKE.length - 80; at += 38 + random() * 34) {
    const lanes = [0, 1, 2].sort(() => random() - .5), roll = random();
    if (roll < .16) things.push({ kind: 'boost', lane: lanes[0], at });
    else if (roll < .26) things.push({ kind: 'ramp', lane: lanes[0], at });
    else {
      things.push({ kind: random() < .5 ? 'cactus' : 'rock', lane: lanes[0], at });
      if (roll > .75) things.push({ kind: random() < .5 ? 'cactus' : 'rock', lane: lanes[1], at: at + 6 });
    }
  }
  return things;
}

export const desertBike: MinigameRules<BikeState> = {
  create(seed) {
    const random = rng(seed);
    return {
      time: 0, countdown: 2, you: { at: 0, speed: 0, lane: 1, from: 1, shift: 1, crashed: 0, boosted: 0, air: 0 },
      rivals: BIKE.rivals.map(([speed], i) => ({ at: 0, speed, lane: [0, 2, 1][i], finished: null })),
      things: layCourse(random), finished: null, place: 1, crashes: 0, held: false, random,
    };
  },
  step(s, input, dt) {
    if (s.finished !== null) return s;
    if (s.countdown > 0) { s.countdown -= dt; return s; }
    s.time += dt;
    const y = s.you;
    // A lane change per press of left or right, or a tap on the side of the board.
    const tap = input.pointer?.pressed ? (input.pointer.x < 320 ? -1 : 1) : 0;
    const steer = tap || (!s.held ? (input.left ? -1 : 0) + (input.right ? 1 : 0) : 0);
    s.held = input.left || input.right;
    if (steer && y.air === 0 && y.crashed === 0) { const to = Math.max(0, Math.min(BIKE.lanes - 1, y.lane + steer)); if (to !== y.lane) { y.from = y.lane; y.lane = to; y.shift = 0; } }
    y.shift = Math.min(1, y.shift + dt / BIKE.laneTime);
    y.crashed = Math.max(0, y.crashed - dt); y.boosted = Math.max(0, y.boosted - dt); y.air = Math.max(0, y.air - dt);
    const top = BIKE.top + (y.boosted > 0 ? BIKE.boost : 0);
    if (y.crashed > 0) y.speed = Math.max(BIKE.crash * .5, y.speed - BIKE.brake * dt);
    else if (input.down || input.alt) y.speed = Math.max(0, y.speed - BIKE.brake * dt);
    else y.speed = Math.min(top, y.speed + BIKE.accel * (y.boosted > 0 ? 2 : 1) * dt);
    const before = y.at;
    y.at += y.speed * dt;
    // What the bike meets in its lane: the lane it is moving into counts once it is halfway across.
    const lane = y.shift >= .5 ? y.lane : y.from;
    for (const t of s.things) {
      if (t.used || t.lane !== lane || t.at < before || t.at > y.at) continue;
      if (t.kind === 'boost') { y.boosted = BIKE.boostTime; t.used = true; }
      else if (t.kind === 'ramp') { y.air = BIKE.air; t.used = true; }
      else if (y.air === 0) { y.crashed = BIKE.crashTime; y.speed = Math.min(y.speed, BIKE.crash); s.crashes++; t.used = true; }
    }
    for (const [i, r] of s.rivals.entries()) {
      if (r.finished !== null) continue;
      r.at += (r.speed + Math.sin(s.time * BIKE.rivals[i][1] + i) * 2) * dt;
      if (r.at >= BIKE.length) r.finished = s.time;
    }
    if (y.at >= BIKE.length) {
      s.finished = Math.round((s.time - (y.at - BIKE.length) / Math.max(1, y.speed)) * 10) / 10;
      s.place = 1 + s.rivals.filter(r => r.finished !== null && r.finished < s.finished!).length;
    } else s.place = 1 + s.rivals.filter(r => r.at > y.at).length;
    return s;
  },
  hud: s => ({ score: `第 ${s.place} 名`, status: s.countdown > 0 ? `${Math.ceil(s.countdown)}…` : s.finished !== null ? '抵達終點' : `${Math.round(s.you.speed * 3.6)} km/h　剩 ${Math.max(0, Math.round(BIKE.length - s.you.at))} m` }),
  result(s) {
    if (s.finished === null) return null;
    const score = Math.max(0, Math.round((5 - s.place) * 500 + (BIKE.par - s.finished) * 30));
    return { score, grade: s.place === 1 ? (s.finished <= BIKE.par ? 'S' : 'A') : s.place === 2 ? 'B' : 'C', line: `第 ${s.place} 名，${s.finished.toFixed(1)} 秒，撞到 ${s.crashes} 次` };
  },
};
