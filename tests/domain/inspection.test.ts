import { describe, expect, it } from 'vitest';
import { CHANGE_IDS, EMPTY_INSPECTION_LOG, ROOMS_TO_PASS, leaveRoom, logVerdict, startInspection, type Inspection } from '../../src/domain/minigames/inspection';
import { rng } from '../../src/domain/math/rng';

const right = (s: Inspection) => s.original || !s.change ? 'on' as const : 'back' as const;
const wrong = (s: Inspection) => right(s) === 'on' ? 'back' as const : 'on' as const;

describe('the gallery inspection', () => {
  it('is done after room 0 and six right answers in a row, whatever the draw', () => {
    for (let seed = 0; seed < 40; seed++) {
      const random = rng(seed); let state = startInspection(), steps = 0, outcome = '';
      do { const v = leaveRoom(state, right(state), random); state = v.next; outcome = v.outcome; steps++; } while (outcome !== 'done' && steps < 50);
      expect(steps).toBe(ROOMS_TO_PASS + 1); expect(state.right).toBe(ROOMS_TO_PASS);
    }
  });
  it('goes back to room 0, as it should be, after one wrong answer', () => {
    const random = rng(3); let state = startInspection();
    for (let i = 0; i < 4; i++) state = leaveRoom(state, right(state), random).next;
    expect(state.right).toBe(3);
    const left = state.change, v = leaveRoom(state, wrong(state), random);
    expect(v.outcome).toBe('wrong'); expect(v.was).toBe(left);
    expect(v.next).toMatchObject({ right: 0, original: true, change: null });
  });
  it('never counts or changes room 0, even for someone who turns back in it', () => {
    const v = leaveRoom(startInspection(), 'back', () => 0);
    expect(v.outcome).toBe('learnt'); expect(v.next).toEqual(startInspection());
  });
  it('shows every change once before any comes back, and mixes rooms with and without one', () => {
    const random = rng(11), seen: string[] = []; let state = startInspection(), plain = 0, run = 0, longest = 0, last: boolean | null = null;
    for (let i = 0; i < 400; i++) {
      // Always wrong, so the walk never ends; what has been shown is remembered across the restarts.
      state = leaveRoom(state, state.original ? 'on' : wrong(state), random).next;
      if (state.original) continue;
      const changed = state.change !== null; run = changed === last ? run + 1 : 1; last = changed; longest = Math.max(longest, run);
      if (state.change) seen.push(state.change); else plain++;
    }
    expect(new Set(seen.slice(0, CHANGE_IDS.length)).size).toBe(CHANGE_IDS.length);
    expect(plain).toBeGreaterThan(40); expect(seen.length).toBeGreaterThan(plain * .8);
  });
  it('gives the same answer at most three times running', () => {
    for (const roll of [0, .999]) {
      let state = startInspection(), longest = 0, run = 0, last: boolean | null = null;
      for (let i = 0; i < ROOMS_TO_PASS; i++) { state = leaveRoom(state, right(state), () => roll).next; const c = state.change !== null; run = c === last ? run + 1 : 1; last = c; longest = Math.max(longest, run); }
      expect(longest).toBe(3);
    }
  });
  it('writes caught changes and finished inspections in the book, each change once', () => {
    const room = (over: Partial<Inspection>): Inspection => ({ right: 0, original: false, change: null, shown: [], run: 0, ...over });
    let { log, first } = logVerdict(EMPTY_INSPECTION_LOG, leaveRoom(room({ change: 'snowman' }), 'back', () => .9));
    expect(first).toBe(true); expect(log).toEqual({ finished: 0, caught: ['snowman'] });
    ({ log, first } = logVerdict(log, leaveRoom(room({ change: 'snowman', right: ROOMS_TO_PASS - 1 }), 'back', () => .9)));
    expect(first).toBe(false); expect(log).toEqual({ finished: 1, caught: ['snowman'] });
    expect(logVerdict(log, leaveRoom(room({ change: 'fish-turned' }), 'on', () => .9)).log).toBe(log);
  });
});
