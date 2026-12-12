import { BOARD, clamp, gradeOf, rng, type MinigameRules } from './minigame';

/**
 * 打雪仗: the town's children hide behind five snow walls and pop up to throw. Aim and throw back; when one winds
 * up at you, duck behind your own wall until it has flown. Three hits and you are out; otherwise a minute.
 */
export const SNOW = {
  seconds: 60, lives: 3, walls: [96, 208, 320, 432, 544] as const, wallY: 150, wallHalf: 40,
  aimSpeed: 430, flight: .32, cooldown: .38, up: [1.3, 2.3] as const, spawn: [.55, 1.2] as const, windUp: 1.1, throwChance: .45, stun: .9,
} as const;
export interface Kid { wall: number; up: number; windUp: number | null; hit: number | null }
export interface Snowball { x: number; y: number; t: number }
export interface SnowState {
  time: number; lives: number; aim: { x: number; y: number }; ducking: boolean; stunned: number; cooldown: number;
  kids: Kid[]; flying: Snowball[]; incoming: { wall: number; t: number }[]; nextKid: number;
  score: number; hits: number; combo: number; best: number; thrown: number; over: boolean;
  random: () => number;
}

export const snowballFight: MinigameRules<SnowState> = {
  create(seed) {
    return { time: SNOW.seconds, lives: SNOW.lives, aim: { x: BOARD.width / 2, y: SNOW.wallY - 20 }, ducking: false, stunned: 0, cooldown: 0, kids: [], flying: [], incoming: [], nextKid: .8, score: 0, hits: 0, combo: 0, best: 0, thrown: 0, over: false, random: rng(seed) };
  },
  step(s, input, dt) {
    if (s.over) return s;
    s.time = Math.max(0, s.time - dt);
    s.stunned = Math.max(0, s.stunned - dt); s.cooldown = Math.max(0, s.cooldown - dt);
    s.ducking = (input.down || input.alt) && s.stunned === 0;
    if (input.pointer) { s.aim.x = input.pointer.x; s.aim.y = input.pointer.y; }
    s.aim.x = clamp(s.aim.x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * SNOW.aimSpeed * dt, 30, BOARD.width - 30);
    // Down ducks, so the keys aim along the walls only; a pointer aims anywhere.
    s.aim.y = input.pointer ? clamp(s.aim.y, 40, 260) : SNOW.wallY - 30;
    if ((input.actionPressed || input.pointer?.pressed) && !s.ducking && s.stunned === 0 && s.cooldown === 0) {
      s.flying.push({ x: s.aim.x, y: s.aim.y, t: 0 }); s.cooldown = SNOW.cooldown; s.thrown++;
    }
    // Your snowballs land after a short flight; a child up behind the wall they reach is hit.
    for (const ball of s.flying) {
      ball.t += dt;
      if (ball.t < SNOW.flight) continue;
      const kid = s.kids.find(k => k.hit === null && Math.abs(SNOW.walls[k.wall] - ball.x) <= SNOW.wallHalf && ball.y <= SNOW.wallY + 10 && ball.y >= SNOW.wallY - 90);
      if (kid) { kid.hit = 0; kid.windUp = null; s.hits++; s.combo++; s.best = Math.max(s.best, s.combo); s.score += 100 + Math.min(s.combo - 1, 10) * 20; }
      else s.combo = 0;
    }
    s.flying = s.flying.filter(b => b.t < SNOW.flight);
    // Children pop up at free walls; some wind up to throw.
    s.nextKid -= dt;
    if (s.nextKid <= 0 && s.time > 1.5) {
      const free = SNOW.walls.map((_, i) => i).filter(i => !s.kids.some(k => k.wall === i));
      if (free.length) {
        const wall = free[Math.floor(s.random() * free.length)];
        s.kids.push({ wall, up: SNOW.up[0] + s.random() * (SNOW.up[1] - SNOW.up[0]), windUp: s.random() < SNOW.throwChance + (SNOW.seconds - s.time) / 300 ? SNOW.windUp : null, hit: null });
      }
      const pace = 1 - (SNOW.seconds - s.time) / SNOW.seconds * .35;
      s.nextKid = (SNOW.spawn[0] + s.random() * (SNOW.spawn[1] - SNOW.spawn[0])) * pace;
    }
    for (const kid of s.kids) {
      if (kid.hit !== null) { kid.hit += dt; continue; }
      kid.up -= dt;
      if (kid.windUp !== null) { kid.windUp -= dt; if (kid.windUp <= 0) { kid.windUp = null; s.incoming.push({ wall: kid.wall, t: .45 }); kid.up = Math.min(kid.up, .3); } }
    }
    s.kids = s.kids.filter(k => (k.hit === null ? k.up > 0 : k.hit < .5));
    // Their snowballs reach you after a moment; ducking lets them fly over.
    for (const ball of s.incoming) {
      ball.t -= dt;
      if (ball.t > 0) continue;
      if (!s.ducking) { s.lives--; s.stunned = SNOW.stun; s.combo = 0; }
    }
    s.incoming = s.incoming.filter(b => b.t > 0);
    if (s.time <= 0 || s.lives <= 0) s.over = true;
    return s;
  },
  hud: s => ({ score: `${s.score}`, status: s.over ? (s.lives > 0 ? '時間到' : '被打中三次') : `剩 ${Math.ceil(s.time)} 秒　${'❄'.repeat(s.lives)}` }),
  result(s) {
    if (!s.over) return null;
    const score = s.score + (s.lives > 0 ? s.lives * 200 : 0);
    return { score, grade: gradeOf(score, 3400, 2400, 1300), line: `命中 ${s.hits} 次（投出 ${s.thrown} 球），最高連擊 ${s.best}${s.lives > 0 ? `，剩 ${s.lives} 條命` : ''}` };
  },
};
