import { BOARD, clamp, gradeOf, rng, type MinigameInput, type MinigameRules } from './minigame';

/**
 * 妖精網球: a court seen from above, the knight at the bottom and a fairy at the top. Swing as the ball comes into
 * reach to send it back; where it meets the racket, and the way you are moving, decide its angle. First to five.
 */
export const TENNIS = {
  target: 5, reach: 34, playerSpeed: 300, playerY: [250, 335] as const, fairyY: 34,
  ballStart: 260, ballGain: 18, ballMax: 560, fairyStart: 190, fairyGain: 22, swing: .22, serveDelay: 1.1, court: [70, 570] as const,
} as const;
export type TennisPhase = 'serve' | 'rally' | 'point' | 'over';
export interface TennisState {
  phase: TennisPhase; timer: number;
  you: { x: number; y: number; swing: number }; fairy: { x: number; swing: number; aim: number };
  ball: { x: number; y: number; vx: number; vy: number; speed: number };
  score: [number, number]; server: 0 | 1; rally: number; longest: number; lastPoint: 0 | 1 | null;
  random: () => number;
}

function serve(s: TennisState): void {
  const fromYou = s.server === 0;
  s.phase = 'serve'; s.timer = TENNIS.serveDelay; s.rally = 0;
  s.you.x = BOARD.width / 2; s.you.y = TENNIS.playerY[1] - 15; s.fairy.x = BOARD.width / 2;
  s.ball = { x: BOARD.width / 2, y: fromYou ? s.you.y - 20 : TENNIS.fairyY + 20, vx: 0, vy: 0, speed: TENNIS.ballStart };
}
function launch(s: TennisState, upward: boolean, offset: number): void {
  s.ball.speed = Math.min(TENNIS.ballMax, s.ball.speed + TENNIS.ballGain);
  const angle = clamp(offset, -1, 1) * .9;
  s.ball.vx = Math.sin(angle) * s.ball.speed; s.ball.vy = Math.cos(angle) * s.ball.speed * (upward ? -1 : 1);
  s.rally++; s.longest = Math.max(s.longest, s.rally);
}
function point(s: TennisState, to: 0 | 1): void {
  s.score[to]++; s.lastPoint = to; s.server = to;
  if (s.score[to] >= TENNIS.target) { s.phase = 'over'; return; }
  s.phase = 'point'; s.timer = 1.2;
}

export const fairyTennis: MinigameRules<TennisState> = {
  create(seed) {
    const s: TennisState = { phase: 'serve', timer: 0, you: { x: 320, y: 320, swing: 0 }, fairy: { x: 320, swing: 0, aim: 0 }, ball: { x: 320, y: 300, vx: 0, vy: 0, speed: TENNIS.ballStart }, score: [0, 0], server: 0, rally: 0, longest: 0, lastPoint: null, random: rng(seed) };
    serve(s);
    return s;
  },
  step(s, input: MinigameInput, dt) {
    if (s.phase === 'over') return s;
    s.timer -= dt;
    if (s.phase === 'point') { if (s.timer <= 0) serve(s); return s; }
    // The knight runs anywhere in the near court.
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0), dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (input.pointer) { s.you.x += clamp(input.pointer.x - s.you.x, -TENNIS.playerSpeed * dt, TENNIS.playerSpeed * dt); }
    s.you.x = clamp(s.you.x + dx * TENNIS.playerSpeed * dt, TENNIS.court[0], TENNIS.court[1]);
    s.you.y = clamp(s.you.y + dy * TENNIS.playerSpeed * .7 * dt, ...TENNIS.playerY);
    s.you.swing = Math.max(0, s.you.swing - dt);
    s.fairy.swing = Math.max(0, s.fairy.swing - dt);
    if (input.actionPressed || input.pointer?.pressed) s.you.swing = TENNIS.swing;
    if (s.phase === 'serve') {
      if (s.server === 0) {
        s.ball.x = s.you.x; s.ball.y = s.you.y - 20;
        // The knight serves with a swing, or by itself after a few seconds' wait.
        if (s.you.swing === TENNIS.swing || s.timer <= -3) { s.phase = 'rally'; launch(s, true, (s.random() - .5) * .6 + dx * .3); }
      } else if (s.timer <= 0) { s.phase = 'rally'; s.fairy.swing = TENNIS.swing; launch(s, false, (s.random() - .5) * 1.1); }
      return s;
    }
    // The ball flies, off the side lines.
    const b = s.ball;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < TENNIS.court[0]) { b.x = 2 * TENNIS.court[0] - b.x; b.vx = Math.abs(b.vx); }
    if (b.x > TENNIS.court[1]) { b.x = 2 * TENNIS.court[1] - b.x; b.vx = -Math.abs(b.vx); }
    // The fairy chases where the ball will be, a little slower each point she is ahead, and now and then misjudges.
    const fairySpeed = TENNIS.fairyStart + TENNIS.fairyGain * (s.score[0] + s.score[1]) - (s.score[1] - s.score[0]) * 12;
    if (b.vy < 0) {
      const t = (b.y - TENNIS.fairyY) / -b.vy; let guess = b.x + b.vx * t;
      while (guess < TENNIS.court[0] || guess > TENNIS.court[1]) guess = guess < TENNIS.court[0] ? 2 * TENNIS.court[0] - guess : 2 * TENNIS.court[1] - guess;
      s.fairy.x += clamp(guess + s.fairy.aim - s.fairy.x, -fairySpeed * dt, fairySpeed * dt);
      if (b.y <= TENNIS.fairyY + 8) {
        if (Math.abs(b.x - s.fairy.x) <= TENNIS.reach) { s.fairy.swing = TENNIS.swing; s.fairy.aim = (s.random() - .5) * 60; launch(s, false, (s.random() - .5) * 1.4); b.y = TENNIS.fairyY + 8; }
        else if (b.y < 0) point(s, 0);
      }
    } else {
      s.fairy.x += clamp(BOARD.width / 2 - s.fairy.x, -fairySpeed * .4 * dt, fairySpeed * .4 * dt);
      // The knight's swing meets the ball within reach while it is still in the air above the racket.
      const near = Math.hypot(b.x - s.you.x, b.y - (s.you.y - 12)) <= TENNIS.reach;
      if (near && s.you.swing > 0) { launch(s, true, (b.x - s.you.x) / TENNIS.reach * .8 + dx * .35); s.you.swing = 0; b.y = s.you.y - 12 - TENNIS.reach; }
      else if (b.y > BOARD.height + 10) point(s, 1);
    }
    return s;
  },
  hud: s => ({ score: `${s.score[0]} — ${s.score[1]}`, status: s.phase === 'over' ? (s.score[0] > s.score[1] ? '你贏了！' : '妖精獲勝') : s.phase === 'serve' && s.server === 0 ? '按揮拍發球' : s.phase === 'point' ? (s.lastPoint === 0 ? '得分！' : '失分') : `連續 ${s.rally} 球` }),
  result(s) {
    if (s.phase !== 'over') return null;
    const won = s.score[0] > s.score[1], score = s.score[0] * 100 + s.longest * 20 + (won ? 300 : 0) - s.score[1] * 40;
    return { score: Math.max(0, score), grade: won ? gradeOf(5 - s.score[1], 5, 3, 0) : 'C', line: `${s.score[0]} — ${s.score[1]}${won ? ' 勝利' : ' 落敗'}，最長連續 ${s.longest} 球` };
  },
};
