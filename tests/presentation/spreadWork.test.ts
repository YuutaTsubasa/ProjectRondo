import { expect, it } from 'vitest';
import { finish, runFor, type Steps } from '../../src/presentation/region/spreadWork';
function* count(n: number, seen: number[]): Steps<string> { for (let i = 0; i < n; i++) { seen.push(i); yield; } return 'done'; }
/** A clock on which every reading is a millisecond later. */
const clock = () => { let t = 0; return () => t++; };

it('puts work down when its time is up and picks it up where it was', () => {
  const seen: number[] = [], steps = count(10, seen), now = clock();
  expect(runFor(steps, 4, now)).toBe(false); expect(seen).toEqual([0, 1, 2, 3]);
  while (!runFor(steps, 4, now));
  expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});
it('always gets on by one step, however little time there is', () => {
  const seen: number[] = [];
  expect(runFor(count(3, seen), 0, clock())).toBe(false); expect(seen).toEqual([0]);
});
it('finishes at once when asked, begun or not', () => {
  const seen: number[] = [], steps = count(5, seen); steps.next();
  expect(finish(steps)).toBe('done'); expect(seen).toHaveLength(5);
});
