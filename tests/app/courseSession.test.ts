// @vitest-environment jsdom
import {readStageBest} from '../../src/app/stageRecords';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { createSpeedRun, type SpeedEvent } from '../../src/domain/speed/speedRun';
import { getSpeedStage } from '../../src/domain/speed/speedStages';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Animation } from '@babylonjs/core/Animations/animation';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { PrecisionDate } from '@babylonjs/core/Misc/precisionDate';
import CourseSession from '../../src/app/CourseSession.svelte';
const stub = vi.hoisted(() => ({ build: vi.fn(), disposeEngine: vi.fn(), frame: (() => {}) as () => void, delta: 20 }));
vi.mock('../../src/presentation/speed/speedScene', () => ({ createSpeedScene: stub.build }));
vi.mock('@babylonjs/core/Engines/engine', () => ({ Engine: class {
  runRenderLoop(fn: () => void) { stub.frame = fn; }
  resize() {} getDeltaTime() { return stub.delta; } dispose() { stub.disposeEngine(); }
} }));
beforeEach(()=>{localStorage.clear();vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));});
afterEach(()=>vi.unstubAllGlobals());
let app: ReturnType<typeof mount> | undefined;
const settle = async () => { flushSync(); await new Promise(r => setTimeout(r, 0)); flushSync(); };
afterEach(async () => { if(app) await unmount(app); app=undefined; document.body.innerHTML=''; vi.clearAllMocks(); vi.restoreAllMocks(); });
function level(id = 'course') {
  let run = createSpeedRun(getSpeedStage(id)), queued: SpeedEvent[] = [];
  return {
    scene: { render: vi.fn(), resetLastAnimationTimeFrame: vi.fn() }, get run() { return run; }, suspendInput: vi.fn(), dispose: vi.fn(),
    restart: vi.fn(() => { run = createSpeedRun(getSpeedStage(id)); }), step: vi.fn((_dt: number) => queued.splice(0)),
    finish() { run.time = 51; run.finished = true; queued = ['finish']; },
  };
}
/** Crosses the goal and plays out the moment before the results: 1.3 s at the stubbed 20 ms a frame. */
async function finish(course: ReturnType<typeof level>) { course.finish(); for (let i = 0; i < 70; i++) stub.frame(); await settle(); }
it('reports each completed expedition once and prioritizes its return action', async () => {
  const course = level(), onComplete = vi.fn(), onExit = vi.fn(); stub.build.mockResolvedValue(course);
  app = mount(CourseSession, { target: document.body, props: { onReady: vi.fn(), onFailure: vi.fn(), onComplete, onExit, exitLabel: '返回白潮原野' } }); await settle();
  course.finish(); stub.frame(); await settle();
  expect(onComplete).toHaveBeenCalledTimes(1); expect(document.body.textContent).not.toContain('STAGE CLEAR');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await settle(); expect(document.querySelector('.pause-screen')).toBeNull();
  for (let i = 0; i < 70; i++) stub.frame(); await settle();
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(readStageBest('course')).toBe(51); expect(course.suspendInput).toHaveBeenLastCalledWith(true);
  expect(document.body.textContent).toContain('STAGE CLEAR');
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')];
  expect(buttons[0]?.textContent).toContain('返回白潮原野');
  expect(document.activeElement).toBe(buttons[0]);
  buttons.find(button => button.textContent?.includes('重新挑戰'))!.click(); await settle();
  expect(onComplete).toHaveBeenCalledTimes(1);
  stub.frame(); // Discard stale restart delta.
  await finish(course); expect(onComplete).toHaveBeenCalledTimes(2);
  document.querySelector<HTMLButtonElement>('[role=dialog] button')!.click();
  expect(onExit).toHaveBeenCalledTimes(1); expect(onComplete).toHaveBeenCalledTimes(2);
});
it('does not complete an expedition when paused, restarted or abandoned', async () => {
  const course = level(), onComplete = vi.fn(), onExit = vi.fn(); stub.build.mockResolvedValue(course);
  app = mount(CourseSession, { target: document.body, props: { onReady: vi.fn(), onFailure: vi.fn(), onComplete, onExit, exitLabel: '返回白潮原野' } }); await settle();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await settle();
  [...document.querySelectorAll('button')].find(button => button.textContent?.includes('重新開始'))!.click(); await settle();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await settle();
  const exit = [...document.querySelectorAll('button')].find(button => button.textContent?.includes('返回白潮原野'));
  expect(exit).toBeDefined(); exit!.click();
  expect(onExit).toHaveBeenCalledTimes(1); expect(onComplete).not.toHaveBeenCalled();
});
it('pauses, resumes and resets a completed run without reloading the scene', async () => {
  const course=level(), ready=vi.fn(); stub.build.mockResolvedValue(course);
  app=mount(CourseSession,{target:document.body,props:{onReady:ready,onFailure:vi.fn(),onExit:vi.fn()}}); await settle();
  expect(ready).toHaveBeenCalledTimes(1);
  stub.frame(); expect(course.scene.render).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); await settle();
  stub.frame(); expect(course.scene.render).toHaveBeenCalledTimes(1); expect(document.body.textContent).toContain('PAUSE');
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); await settle();
  stub.frame(); // Discard the first engine delta after resuming.
  await finish(course);
  expect(document.body.textContent).toContain('STAGE CLEAR'); const frames=course.scene.render.mock.calls.length;
  expect(document.querySelector('[role=dialog] button')?.textContent).toContain('重新挑戰');
  expect(document.querySelector('[role=dialog] button:last-child')?.textContent).toContain('返回主選單');
  stub.frame(); expect(course.scene.render).toHaveBeenCalledTimes(frames);
  [...document.querySelectorAll('button')].find(b=>b.textContent?.includes('重新挑戰'))!.click(); await settle();
  expect(stub.build).toHaveBeenCalledTimes(1); expect(document.body.textContent).not.toContain('STAGE CLEAR');
  expect(document.body.textContent).toContain('00:00'); expect(course.restart).toHaveBeenCalledTimes(1);
});
it('defers engine teardown until a pending course build is disposed after unmount', async () => {
  const course=level(), ready=vi.fn(), failure=vi.fn();
  let resolve!: (value: unknown) => void; stub.build.mockReturnValue(new Promise(r=>{resolve=r;}));
  app=mount(CourseSession,{target:document.body,props:{onReady:ready,onFailure:failure}}); await settle();
  await unmount(app); app=undefined;
  expect(stub.disposeEngine).not.toHaveBeenCalled();
  resolve(course); await settle();
  expect(course.dispose).toHaveBeenCalledTimes(1); expect(stub.disposeEngine).toHaveBeenCalledTimes(1);
  expect(ready).not.toHaveBeenCalled(); expect(failure).not.toHaveBeenCalled();
});

/** A real Babylon clip, driven by the mounted session's render callback. Pin only the clock;
 * constant-animation mode would hide the wall-clock jump this regression is intended to catch. */
function animatedLevel() {
  let now = 1000;
  vi.spyOn(PrecisionDate, 'Now', 'get').mockImplementation(() => now);
  const engine = new NullEngine();
  engine.getDeltaTime = () => 20;
  const scene = new Scene(engine);
  scene.activeCamera = new TargetCamera('camera', new Vector3(0, 0, -10), scene);
  const bone = new TransformNode('bone', scene);
  const animation = new Animation('jumpPose', 'position.y', 60, Animation.ANIMATIONTYPE_FLOAT);
  animation.setKeys([{ frame: 0, value: 0 }, { frame: 60, value: 1 }]);
  const group = new AnimationGroup('jump', scene);
  group.addTargetedAnimation(animation, bone);
  group.start(false);
  // The builder has already evaluated a pose before it hands the scene to CourseSession.
  scene.render(); now += 20; scene.render();
  return {
    ...level(), scene, bone,
    advanceClock(ms: number) { now += ms; },
    dispose() { scene.dispose(); engine.dispose(); },
  };
}

it.each(['resume', 'restart', 'visibility'] as const)('excludes paused wall time from a real animation on %s', async (action) => {
  const course = animatedLevel();
  stub.build.mockResolvedValue(course);
  app = mount(CourseSession, { target: document.body, props: { onReady: vi.fn(), onFailure: vi.fn() } });
  await settle();
  course.advanceClock(20); stub.frame();
  const before = course.bone.position.y;
  if (action === 'visibility') {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
  } else {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  }
  await settle();
  course.advanceClock(800); stub.frame();
  expect(course.bone.position.y).toBe(before);
  if (action === 'restart') {
    [...document.querySelectorAll('button')].find(button => button.textContent?.includes('重新開始'))!.click();
  } else {
    if (action === 'visibility') vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  }
  await settle();
  course.advanceClock(20); stub.frame();
  expect(course.bone.position.y).toBe(before); course.advanceClock(20); stub.frame();
  expect(course.bone.position.y - before).toBeCloseTo(0.02, 6);
  expect(course.bone.position.y).toBeLessThan(0.1);
});

it('does not charge scene loading time to a clip evaluated before the course becomes ready', async () => {
  const course = animatedLevel();
  const before = course.bone.position.y;
  let resolve!: (value: unknown) => void;
  stub.build.mockReturnValue(new Promise(done => { resolve = done; }));
  app = mount(CourseSession, { target: document.body, props: { onReady: vi.fn(), onFailure: vi.fn() } });
  await settle();
  course.advanceClock(800);
  resolve(course); await settle();
  course.advanceClock(20); stub.frame();
  expect(course.bone.position.y - before).toBeCloseTo(0.02, 6);
});

 it.each(['resume','visibility','restart'] as const)('discards the first resumed simulation frame on %s', async action => {
  const scene=level();stub.build.mockResolvedValue(scene);
  app=mount(CourseSession,{target:document.body,props:{onReady:vi.fn(),onFailure:vi.fn()}});await settle();
  stub.frame();
  if(action==='visibility') {
    vi.spyOn(document,'hidden','get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
  } else window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  await settle();
  if(action==='restart') [...document.querySelectorAll('button')].find(b=>b.textContent?.includes('重新開始'))!.click();
  else {
    if(action==='visibility')vi.spyOn(document,'hidden','get').mockReturnValue(false);
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  }
  await settle();
  const calls=scene.scene.render.mock.calls.length;
  stub.frame();expect(scene.scene.render).toHaveBeenCalledTimes(calls);
  stub.frame();expect(scene.scene.render).toHaveBeenCalledTimes(calls+1);
 });

it('builds the selected stage, shows its run on the HUD and clears it on restart', async () => {
  const stage = getSpeedStage('course-2'), course = level(stage.id); stub.build.mockResolvedValue(course);
  app = mount(CourseSession, { target: document.body, props: { stageId: stage.id, onReady: vi.fn(), onFailure: vi.fn(), onExit: vi.fn() } }); await settle();
  expect(stub.build.mock.calls[0][1]).toBe(stage); expect(course.suspendInput).toHaveBeenLastCalledWith(false);
  course.run.takenCoins.add(0); course.run.downTargets.add(0); course.run.energy = .5; stub.frame(); await settle();
  for (const label of ['金幣 1 / ' + stage.coins.length, '守衛 1 / ' + stage.guards, '衝刺能量 50 / 100']) expect(document.querySelector(`[aria-label="${label}"]`), label).not.toBeNull();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await settle();
  [...document.querySelectorAll('button')].find(b => b.textContent?.includes('重新開始'))!.click(); await settle();
  expect(document.querySelector('[aria-label="金幣 0 / ' + stage.coins.length + '"]')).not.toBeNull();
});
it('never hands the run a frame longer than 50 ms', async () => {
  const course = level(); stub.build.mockResolvedValue(course);
  app = mount(CourseSession, { target: document.body, props: { onReady: vi.fn(), onFailure: vi.fn() } }); await settle();
  stub.delta = 900; stub.frame(); stub.delta = 20;
  expect(course.step).toHaveBeenLastCalledWith(.05);
});
