/**
 * One-on-one beach volleyball in the spirit of the Virtual series' 虛擬排球王, given a second floor axis.
 * Units follow that game: pixels and 1/60 s frames, 60 px to the metre. `a` runs along the court (0 to 960,
 * net at 480), `l` across it (±LATERAL), `y` downwards from the sky with the sand at GROUND.
 * Rules: the ball bounces off anyone it touches; jump and press hit in the air to spike; press hit while
 * moving on the ground to dive. A ball that lands on your side scores for the other. Out of bounds there
 * are no outs: like the original, the ball comes back off invisible walls.
 */
export const COURT = { length: 960, net: 480, netHalf: 7, netTop: 290, ground: 470, lateral: 240, ballRadius: 24 } as const;
export const PX_PER_METRE = 60;

const BALL_G = .32, BALL_MAX_SPEED = 26, NET_BOUNCE = .85;
const PLAYER_G = .85, PLAYER_HALF = 34;
const HIT_COOLDOWN = 10, SPIKE_WINDOW = 14, LATE_SPIKE_FRAMES = 9, DIVE_FRAMES = 20, RECOVER_FRAMES = 16;
const READY_FRAMES = 50, POINT_FRAMES = 90;
export const START_A = [160, COURT.length - 160] as const;
/** Middling stats of the original's characters. */
const STATS = { speed: 6.3, jump: 16.7, power: .98 } as const;

/** One player's controls in one frame. Forward is towards the net, right is to their right facing it. */
export interface VolleyInput {
  forward: number; right: number;
  jump: boolean; hit: boolean;
  /** Hit was pressed this very frame. */
  hitPressed: boolean;
}
export const NO_INPUT: VolleyInput = { forward: 0, right: 0, jump: false, hit: false, hitPressed: false };

export type PlayerState = 'normal' | 'dive' | 'recover';
export type Phase = 'ready' | 'rally' | 'point' | 'over';
export interface VolleyPlayer {
  readonly side: 0 | 1;
  /** +1 for the near side, whose opponent is at higher `a`. */
  readonly toward: number;
  a: number; l: number; y: number; va: number; vl: number; vy: number;
  onGround: boolean; state: PlayerState; timer: number;
  spikeTimer: number; hitCooldown: number; lateSpike: number;
  /** Frames since this player last struck the ball, for the swing. */
  lastHit: number;
  /** Which way a dive goes, for the pose. */
  diveA: number; diveL: number;
}
export interface Ball { a: number; l: number; y: number; va: number; vl: number; vy: number; spin: number; power: boolean }
export type VolleyEvent =
  | { type: 'whistle' } | { type: 'jump'; side: number } | { type: 'land'; side: number } | { type: 'dive'; side: number }
  | { type: 'hit'; side: number } | { type: 'spike'; side: number } | { type: 'net' } | { type: 'ground'; a: number; l: number }
  | { type: 'score'; side: number } | { type: 'over'; side: number };

export interface BeachMatch {
  readonly target: number;
  readonly players: readonly [VolleyPlayer, VolleyPlayer];
  readonly ball: Ball;
  readonly score: [number, number];
  phase: Phase; server: 0 | 1; timer: number; winner: 0 | 1 | null; lastScorer: 0 | 1 | null; frame: number;
  readonly events: VolleyEvent[];
}

const player = (side: 0 | 1): VolleyPlayer => ({
  side, toward: side === 0 ? 1 : -1, a: START_A[side], l: 0, y: COURT.ground, va: 0, vl: 0, vy: 0,
  onGround: true, state: 'normal', timer: 0, spikeTimer: 0, hitCooldown: 0, lateSpike: 0, lastHit: 99, diveA: 0, diveL: 0,
});

export function createBeachMatch(target = 11, server: 0 | 1 = 0): BeachMatch {
  const m: BeachMatch = { target: Math.max(1, target), players: [player(0), player(1)], ball: { a: 0, l: 0, y: 0, va: 0, vl: 0, vy: 0, spin: 0, power: false }, score: [0, 0], phase: 'ready', server, timer: READY_FRAMES, winner: null, lastScorer: null, frame: 0, events: [] };
  resetRally(m);
  return m;
}

/** The two players' hit spheres: around the chest standing, lower in a dive. */
export function hitSphere(p: VolleyPlayer): { a: number; l: number; y: number; r: number } {
  return p.state === 'dive' ? { a: p.a, l: p.l, y: p.y - 32, r: 44 } : { a: p.a, l: p.l, y: p.y - 62, r: 50 };
}

function resetRally(m: BeachMatch): void {
  for (const p of m.players) Object.assign(p, { a: START_A[p.side], l: 0, y: COURT.ground, va: 0, vl: 0, vy: 0, onGround: true, state: 'normal', timer: 0, spikeTimer: 0, lateSpike: 0, hitCooldown: 0, lastHit: 99 });
  Object.assign(m.ball, { a: START_A[m.server], l: 0, y: 140, va: 0, vl: 0, vy: 0, spin: 0, power: false });
  m.phase = 'ready'; m.timer = READY_FRAMES;
}

/** Moves the match on one frame. */
export function stepMatch(m: BeachMatch, inputs: readonly [VolleyInput, VolleyInput]): void {
  m.events.length = 0; m.frame++;
  if (m.phase === 'over') { for (const p of m.players) updatePlayer(m, p, NO_INPUT, true); return; }
  if (m.phase === 'ready') { if (--m.timer <= 0) { m.phase = 'rally'; m.events.push({ type: 'whistle' }); } return; }
  for (const p of m.players) updatePlayer(m, p, inputs[p.side], false);
  if (m.phase === 'rally') {
    for (const p of m.players) lateSpike(m, p, inputs[p.side]);
    // Two half steps, so a fast ball goes through neither the net nor a player.
    for (let k = 0; k < 2; k++) {
      stepBall(m.ball, .5, m.events);
      for (const p of m.players) collide(m, p, inputs[p.side]);
      if (m.ball.y + COURT.ballRadius >= COURT.ground) { landBall(m); break; }
    }
  } else if (m.phase === 'point') {
    // The ball settles where it fell, for everyone to see.
    const b = m.ball;
    b.vy += BALL_G; b.a += b.va; b.l += b.vl; b.y += b.vy; b.va *= .96; b.vl *= .96;
    if (b.y + COURT.ballRadius >= COURT.ground) { b.y = COURT.ground - COURT.ballRadius; b.vy = -Math.abs(b.vy) * .35; }
    if (--m.timer <= 0) finishPoint(m);
  }
  m.ball.spin += m.ball.va * .02;
}

const clampDir = (forward: number, right: number) => { const n = Math.hypot(forward, right); return n > 1 ? [forward / n, right / n] : [forward, right]; };

function updatePlayer(m: BeachMatch, p: VolleyPlayer, input: VolleyInput, frozen: boolean): void {
  p.lastHit = Math.min(999, p.lastHit + 1);
  if (p.hitCooldown > 0) p.hitCooldown--;
  if (p.spikeTimer > 0) p.spikeTimer--;
  if (p.lateSpike > 0) p.lateSpike--;
  // Input is the player's own: forward is towards the net, right is to their right.
  const [forward, right] = clampDir(input.forward, input.right), da = forward * p.toward, dl = right * p.toward;
  if (p.state === 'dive') { if (--p.timer <= 0 && p.onGround) { p.state = 'recover'; p.timer = RECOVER_FRAMES; } }
  else if (p.state === 'recover') { p.va = p.vl = 0; if (--p.timer <= 0) p.state = 'normal'; }
  else if (frozen) { p.va = p.vl = 0; }
  else {
    p.va = da * STATS.speed; p.vl = dl * STATS.speed;
    if (p.onGround && input.hitPressed && (forward || right) && !input.jump) {
      p.state = 'dive'; p.timer = DIVE_FRAMES; p.va = da * STATS.speed * 2; p.vl = dl * STATS.speed * 2; p.vy = -5; p.onGround = false;
      p.diveA = da; p.diveL = dl;
      m.events.push({ type: 'dive', side: p.side });
    } else if (p.onGround && input.jump) {
      p.vy = -STATS.jump; p.onGround = false;
      m.events.push({ type: 'jump', side: p.side });
      if (input.hitPressed) { p.spikeTimer = SPIKE_WINDOW; p.lastHit = 0; }
    } else if (!p.onGround && input.hitPressed) { p.spikeTimer = SPIKE_WINDOW; p.lastHit = 0; }
    else if (!p.onGround && input.hit) p.spikeTimer = Math.max(p.spikeTimer, SPIKE_WINDOW);
  }
  p.vy += PLAYER_G; p.a += p.va; p.l += p.vl; p.y += p.vy;
  if (p.y >= COURT.ground) {
    if (!p.onGround) m.events.push({ type: 'land', side: p.side });
    p.y = COURT.ground; p.vy = 0; p.onGround = true; p.lateSpike = 0;
    if (p.state === 'dive') { p.va *= .8; p.vl *= .8; }
  }
  const [min, max] = p.side === 0 ? [PLAYER_HALF, COURT.net - COURT.netHalf - PLAYER_HALF] : [COURT.net + COURT.netHalf + PLAYER_HALF, COURT.length - PLAYER_HALF];
  p.a = Math.min(max, Math.max(min, p.a));
  p.l = Math.min(COURT.lateral - PLAYER_HALF, Math.max(-COURT.lateral + PLAYER_HALF, p.l));
}

function capSpeed(b: Ball): void {
  const speed = Math.hypot(b.va, b.vl, b.vy);
  if (speed > BALL_MAX_SPEED) { const k = BALL_MAX_SPEED / speed; b.va *= k; b.vl *= k; b.vy *= k; }
}

function collide(m: BeachMatch, p: VolleyPlayer, input: VolleyInput): void {
  if (p.hitCooldown > 0) return;
  const b = m.ball, s = hitSphere(p), da = b.a - s.a, dl = b.l - s.l, dy = b.y - s.y, dist = Math.hypot(da, dl, dy);
  if (dist >= s.r + COURT.ballRadius) return;
  p.hitCooldown = HIT_COOLDOWN; p.lastHit = 0;
  if (!p.onGround && p.spikeTimer > 0 && p.state === 'normal') {
    spike(p, b, input); p.lateSpike = 0;
    m.events.push({ type: 'spike', side: p.side });
  } else {
    p.lateSpike = !p.onGround && p.state === 'normal' ? LATE_SPIKE_FRAMES : 0;
    b.va = Math.min(9, Math.max(-9, da * .15)) + p.va * .15;
    b.vl = Math.min(6, Math.max(-6, dl * .12)) + p.vl * .15;
    // Straight up from overhead, the ball still drifts over to the other side.
    if (Math.abs(b.va) < .6) b.va = p.toward * .8;
    b.vy = p.state === 'dive' ? -13 : -Math.min(15, Math.max(12, Math.abs(b.vy)));
    b.power = false;
    m.events.push({ type: 'hit', side: p.side });
  }
  capSpeed(b);
  // Out of the sphere, so it is not struck twice.
  const [na, nl, ny] = dist === 0 ? [0, 0, -1] : [da / dist, dl / dist, dy / dist], reach = s.r + COURT.ballRadius + 1;
  b.a = s.a + na * reach; b.l = s.l + nl * reach; b.y = s.y + ny * reach;
  m.players[1 - p.side].lateSpike = 0;
}

/** Hit pressed just after an ordinary touch in the air turns it into a spike from where the ball is. */
function lateSpike(m: BeachMatch, p: VolleyPlayer, input: VolleyInput): void {
  if (p.lateSpike === 0 || !input.hitPressed || p.onGround || p.state !== 'normal') return;
  p.lateSpike = 0;
  if ((m.ball.a < COURT.net) !== (p.side === 0)) return;
  spike(p, m.ball, input); p.lastHit = 0; p.hitCooldown = HIT_COOLDOWN;
  m.events.push({ type: 'spike', side: p.side });
}

/** Forward smashes it down hard, back lobs it, sideways angles it. */
function spike(p: VolleyPlayer, b: Ball, input: VolleyInput): void {
  const forward = Math.sign(input.forward);
  b.va = p.toward * (15 + Math.max(0, forward) * 5) * STATS.power;
  b.vl = p.toward * Math.sign(input.right) * 6 * STATS.power;
  b.vy = (forward < 0 ? -9 : forward > 0 ? 13 : 3) * STATS.power;
  capSpeed(b); b.power = true; p.spikeTimer = 0;
}

/** The ball's flight; `dt` of 1 is a whole frame. Events are left out when only predicting. */
export function stepBall(b: Ball, dt: number, events?: VolleyEvent[]): void {
  const r = COURT.ballRadius;
  b.vy += BALL_G * dt; b.a += b.va * dt; b.l += b.vl * dt; b.y += b.vy * dt;
  if (b.a < r) { b.a = r; b.va = Math.abs(b.va); } else if (b.a > COURT.length - r) { b.a = COURT.length - r; b.va = -Math.abs(b.va); }
  const side = COURT.lateral + 60;
  if (b.l < -side) { b.l = -side; b.vl = Math.abs(b.vl); } else if (b.l > side) { b.l = side; b.vl = -Math.abs(b.vl); }
  // The net: a circle against a rectangle in the along-and-up plane, bounced along the normal.
  const ca = Math.min(COURT.net + COURT.netHalf, Math.max(COURT.net - COURT.netHalf, b.a)), cy = Math.min(COURT.ground, Math.max(COURT.netTop, b.y));
  let na = b.a - ca, ny = b.y - cy;
  const d2 = na * na + ny * ny;
  if (d2 < r * r) {
    let d = Math.sqrt(d2);
    if (d === 0) { na = b.va > 0 ? -1 : 1; ny = 0; d = 1; }
    na /= d; ny /= d;
    b.a = ca + na * r; b.y = cy + ny * r;
    const vn = b.va * na + b.vy * ny;
    if (vn < 0) {
      b.va -= (1 + NET_BOUNCE) * vn * na; b.vy -= (1 + NET_BOUNCE) * vn * ny; b.power = false;
      // A ball sitting on the tape rolls off to one side.
      if (ny < -.7 && Math.abs(b.va) < 1.5) b.va += b.a >= COURT.net ? 1.5 : -1.5;
      events?.push({ type: 'net' });
    }
  }
}

function landBall(m: BeachMatch): void {
  const b = m.ball, scorer: 0 | 1 = b.a < COURT.net ? 1 : 0;
  b.y = COURT.ground - COURT.ballRadius; b.vy = -Math.abs(b.vy) * .45; b.va *= .5; b.vl *= .5; b.power = false;
  m.lastScorer = scorer; m.phase = 'point'; m.timer = POINT_FRAMES; m.score[scorer]++;
  m.events.push({ type: 'ground', a: b.a, l: b.l }, { type: 'score', side: scorer });
}

function finishPoint(m: BeachMatch): void {
  const scorer = m.lastScorer;
  if (scorer === null) return;
  if (m.score[scorer] >= m.target) { m.phase = 'over'; m.winner = scorer; m.events.push({ type: 'over', side: scorer }); return; }
  m.server = scorer; resetRally(m);
}
