import { COURT, START_A, hitSphere, stepBall, type Ball, type BeachMatch, type VolleyInput } from './beachMatch';

/** How well the computer plays, as in 虛擬排球王: aiming error in px, frames between rethinks, and how keen it is. */
export interface AiSkill { readonly error: number; readonly reaction: number; readonly spike: number; readonly dive: number; readonly jumpTiming: number }
export const AI_SKILL = {
  easy: { error: 110, reaction: 18, spike: .25, dive: .15, jumpTiming: .5 },
  normal: { error: 60, reaction: 9, spike: .6, dive: .45, jumpTiming: .8 },
  hard: { error: 24, reaction: 3, spike: .95, dive: .85, jumpTiming: 1 },
} as const satisfies Record<string, AiSkill>;

const HIT_HEIGHT = COURT.ground - 70;

/** Flies a copy of the ball on until it first falls to `y`: where, and how many frames away. */
function predict(ball: Ball, y: number): { a: number; l: number; frames: number } {
  const b = { ...ball };
  for (let t = 1; t <= 240; t++) { stepBall(b, 1); if (b.vy > 0 && b.y >= y) return { a: b.a, l: b.l, frames: t }; }
  return { a: b.a, l: b.l, frames: 240 };
}

/**
 * A computer player for one side: it reads where the ball will come down, runs there, a little behind so its
 * bump carries over the net, dives when it is too late to run, and jumps to spike a ball dropping near the net.
 * It answers with the same input a person would give.
 */
export function createBeachAi(side: 0 | 1, skill: AiSkill = AI_SKILL.normal, random: () => number = Math.random) {
  let wobble = 0, think = 0, held = false;
  let plan = { a: START_A[side] as number, l: 0, frames: 0, landing: null as null | { a: number; l: number } };
  const own = (a: number) => side === 0 ? a < COURT.net : a > COURT.net;
  return (m: BeachMatch): VolleyInput => {
    const me = m.players[side], ball = m.ball, input: VolleyInput = { forward: 0, right: 0, jump: false, hit: false, hitPressed: false };
    if (m.phase !== 'rally') { held = false; return input; }
    if (--think <= 0) {
      think = skill.reaction; wobble = (random() * 2 - 1) * skill.error;
      const fall = predict(ball, HIT_HEIGHT);
      if (own(fall.a)) {
        const back = 20 + Math.abs(fall.a - COURT.net) * .045;
        plan = { a: fall.a - me.toward * back + wobble, l: fall.l + wobble * .4, frames: fall.frames, landing: { a: fall.a, l: fall.l } };
      } else plan = { a: START_A[side] + me.toward * 40 + wobble * .5, l: wobble * .3, frames: fall.frames, landing: null };
    }
    // Into the player's own frame: forward is towards the net, right is to their right.
    const da = plan.a - me.a, dl = plan.l - me.l;
    if (Math.abs(da) > 6) input.forward = Math.sign(da) * me.toward;
    if (Math.abs(dl) > 6) input.right = Math.sign(dl) * me.toward;
    const coming = own(ball.a) || Math.sign(ball.va) === -me.toward;
    if (plan.landing && me.onGround && plan.frames < 22 && own(plan.landing.a)) {
      const need = Math.hypot(plan.landing.a - me.a, plan.landing.l - me.l);
      if (need > 80 && need < 260 && random() < skill.dive * .25) {
        input.hitPressed = true; input.hit = true;
        input.forward = Math.sign(plan.landing.a - me.a) * me.toward; input.right = Math.abs(plan.landing.l - me.l) > 30 ? Math.sign(plan.landing.l - me.l) * me.toward : 0;
        return input;
      }
    }
    const nearNet = Math.abs(me.a - COURT.net) < 230;
    if (me.onGround && coming && ball.vy > -2 && Math.hypot(ball.a - me.a, ball.l - me.l) < 50 && ball.y > COURT.ground - 330 && ball.y < COURT.ground - 170 && nearNet && random() < skill.jumpTiming * .35) input.jump = true;
    if (!me.onGround) {
      const s = hitSphere(me);
      if (Math.hypot(ball.a - s.a, ball.l - s.l, ball.y - s.y) < s.r + COURT.ballRadius + 40 && ball.y < s.y + 10) {
        if (!held && random() < skill.spike) {
          input.hitPressed = input.hit = true;
          const r = random();
          // Near the net, smash down; further back a smash would hit the net, so drive it flat or lob it.
          input.forward = Math.abs(me.a - COURT.net) < 130 ? (r < .75 ? 1 : 0) : r < .3 ? -1 : 0;
          if (random() < .4) input.right = random() < .5 ? -1 : 1;
        }
        held = true;
      }
    } else held = false;
    return input;
  };
}
