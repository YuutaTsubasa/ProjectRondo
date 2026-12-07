// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import CourseHud from '../../src/presentation/course/CourseHud.svelte';
import { createSpeedRun, viewSpeedRun, type SpeedView } from '../../src/domain/speed/speedRun';
import { getSpeedStage } from '../../src/domain/speed/speedStages';
const shown = (id = 'course', over: Partial<SpeedView> = {}) => { const stage = getSpeedStage(id); return { stage, view: { ...viewSpeedRun(createSpeedRun(stage)), ...over } }; };
beforeEach(()=>{vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));});
afterEach(()=>vi.unstubAllGlobals());
let app: ReturnType<typeof mount>;
afterEach(async () => { await unmount(app); document.body.innerHTML = ''; });
const settle = async () => { flushSync(); await new Promise(r => setTimeout(r, 0)); flushSync(); };
it('focuses and traps pause controls including settings, and guards repeated exit actions', async () => {
  const resume = vi.fn(), restart = vi.fn(), exit = vi.fn();
  app = mount(CourseHud, { target: document.body, props: { ...shown('course', { time: 63, falls: 2 }), status: 'paused', onPause: vi.fn(), onResume: resume, onRestart: restart, onExit: exit } });
  await settle();
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')];
  expect(document.activeElement).toBe(buttons[0]);
  buttons[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  expect(document.activeElement).toBe(buttons[buttons.length-1]);
  buttons.slice(0,3).forEach(b => b.click());
  expect(resume).toHaveBeenCalledTimes(1); expect(restart).not.toHaveBeenCalled(); expect(exit).not.toHaveBeenCalled();
  expect(document.querySelector<HTMLElement>('.course-hud')?.inert).toBe(true);
});
it('shows final time/falls and offers replay instead of resuming a finished run', async () => {
  app = mount(CourseHud, { target: document.body, props: { ...shown('course', { time: 83, falls: 2 }), status: 'finished', onPause: vi.fn(), onResume: vi.fn(), onRestart: vi.fn(), onExit: vi.fn() } });
  await settle();
  const dialog = document.querySelector('[role=dialog]')!;
  expect(dialog.textContent).toContain('STAGE CLEAR'); expect(dialog.textContent).toContain('01:23');
  expect(dialog.textContent).toContain('重新挑戰'); expect(dialog.textContent).not.toContain('繼續遊戲');
});

it('Space activates the HUD pause button without queuing a gameplay jump', async () => {
  const { createInput } = await import('../../src/presentation/babylon/input');
  const input = createInput(), pause = vi.fn();
  try {
    app = mount(CourseHud, { target: document.body, props: { ...shown(), status: 'playing', onPause: pause, onResume: vi.fn(), onRestart: vi.fn(), onExit: vi.fn() } });
    await settle();
    const button = document.querySelector<HTMLButtonElement>('[aria-label="暫停關卡"]')!; button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(pause).toHaveBeenCalledTimes(1); expect(input.consumeJump()).toBe(false);
  } finally { input.dispose(); }
});

const idle = { onPause: vi.fn(), onResume: vi.fn(), onRestart: vi.fn(), onExit: vi.fn() };
it('shows boost energy on the meter, with speed and checkpoints', async () => {
  app = mount(CourseHud, { target: document.body, props: { ...shown('course', { energy: .4, v: 65.6, checkpoint: 1 }), status: 'playing', ...idle } });
  await settle(); const meter = document.querySelector('[role=meter]')!;
  expect(meter.getAttribute('aria-label')).toBe('衝刺能量'); expect(meter.getAttribute('aria-valuenow')).toBe('40');
  expect(document.querySelector('.speed')?.textContent).toContain('66'); expect(document.querySelector('[aria-label="紀錄點 1 / 8"]')).not.toBeNull();
});
it('uses the selected stage for the results and the pause screen', async () => {
  const props = shown('course-3', { time: 57, coins: 2 });
  app = mount(CourseHud, { target: document.body, props: { ...props, status: 'finished', ...idle } }); await settle();
  const dialog = document.querySelector('[role=dialog]')!;
  for (const text of [props.stage.title, '2 / ' + props.stage.coins.length, props.stage.times[0] + ' 秒內完成']) expect(dialog.textContent).toContain(text);
  await unmount(app);
  app = mount(CourseHud, { target: document.body, props: { ...shown('course-5'), status: 'paused', ...idle } }); await settle();
  expect(document.querySelector('.chapter')?.textContent).toContain('05');
});
it('explains each move once, also across stages', async () => {
  const hint = () => document.querySelector('.hint')?.textContent;
  // The stages before this test in the file have already explained running.
  app = mount(CourseHud, { target: document.body, props: { ...shown('course', { s: 100 }), status: 'playing', ...idle } }); await settle();
  expect(hint()).toContain('按住 F 衝刺'); await unmount(app);
  app = mount(CourseHud, { target: document.body, props: { ...shown('course-2', { s: 70 }), status: 'playing', ...idle } }); await settle();
  expect(hint()).toBeUndefined();
});
