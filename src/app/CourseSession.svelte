<script lang="ts">
  import UiViewport from '../presentation/layout/UiViewport.svelte';
  import { recordStageClear } from './stageRecords';
  import { onMount, untrack } from 'svelte';
  import { retainMenuPortraitAfter } from '../presentation/menu/sharedMenuPortrait';
  import { Engine } from '@babylonjs/core/Engines/engine';
  import { createLevelSwap } from './levelSwap';
  import { createSpeedScene, type SpeedScene } from '../presentation/speed/speedScene';
  import { getSpeedStage } from '../domain/speed/speedStages';
  import { createSpeedRun, viewSpeedRun } from '../domain/speed/speedRun';
  import CourseHud from '../presentation/course/CourseHud.svelte';
  import DreamVeil from '../presentation/speed/DreamVeil.svelte';
  import { isDreamStage } from '../domain/stage/stageIds';

  let { stageId = 'course', onReady, onFailure, onExit, onComplete, exitLabel = '返回主選單' }: {
    onReady: () => void; onFailure: (error: unknown) => void; onExit?: () => void;
    stageId?: string; onComplete?: () => void; exitLabel?: string;
  } = $props();
  /** The knight runs on past the goal for a moment before the results cover the screen. */
  const OUTRO_SECONDS = 1.3;
  /** A frame longer than this plays in slow motion rather than skipping ahead. */
  const LONGEST_FRAME = .05;
  // A mounted session owns one stage; entry changes remount it.
  const stage = untrack(() => getSpeedStage(stageId));
  let canvas: HTMLCanvasElement;
  let view = $state.raw(viewSpeedRun(createSpeedRun(stage)));
  let status = $state<'loading' | 'playing' | 'paused' | 'finished'>('loading');
  let course: SpeedScene | undefined;
  let discardNextFrame = false, outro = 0;
  /** A dream's veil stays over the first moments of the run while it lifts. */
  let veiled = $state(true);
  /** The push-block room the knight is walking in, by name, or null on the road. */
  let room = $state<string | null>(null);
  $effect(() => { if (status === 'loading') return; const timer = setTimeout(() => veiled = false, 1700); return () => clearTimeout(timer); });

  function pause() {
    // The run is over once the goal is crossed: the results are on their way.
    if (status !== 'playing' || course?.run.finished) return;
    status = 'paused'; course?.suspendInput(true);
  }
  function resume() {
    if (status !== 'paused') return;
    // Babylon clips use wall time even while scene.render is skipped. Discard the paused gap.
    course?.scene.resetLastAnimationTimeFrame();
    discardNextFrame = true;
    status = 'playing'; course?.suspendInput(false); canvas.focus();
  }
  function restart() {
    if (!course) return;
    discardNextFrame = true;
    course.scene.resetLastAnimationTimeFrame();
    course.restart(); view = viewSpeedRun(course.run); status = 'playing';
    course.suspendInput(false); canvas.focus();
  }
  function leave() { course?.suspendInput(true); onExit?.(); }
  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented) return;
    if (event.key !== 'Escape' || event.repeat) return;
    event.preventDefault();
    if (status === 'playing') pause(); else if (status === 'paused') resume();
  }

  // Warm the results-screen portrait once this stage is up; see retainMenuPortraitAfter.
  let stageShown!: () => void;
  const shown = new Promise<void>(resolve => { stageShown = resolve; });
  onMount(() => 'WebGLRenderingContext' in window ? retainMenuPortraitAfter(shown) : undefined);
  onMount(() => {
    let live = true;
    let engine: Engine;
    try { engine = new Engine(canvas, true, { preserveDrawingBuffer: import.meta.env.DEV, stencil: true }); }
    catch (error) { onFailure(error); return; }
    const levels = createLevelSwap<SpeedScene>({ disposeEngine: () => engine.dispose(), onShown: () => { canvas.tabIndex = -1; } });
    engine.runRenderLoop(() => {
      if (status !== 'playing' || !course) return;
      if (document.hidden) { pause(); return; }
      // Engine delta can still include hidden time; skip simulation on this frame.
      if (discardNextFrame) { discardNextFrame = false; course.scene.resetLastAnimationTimeFrame(); return; }
      const dt = Math.min(LONGEST_FRAME, engine.getDeltaTime() / 1000);
      const events = course.step(dt);
      course.scene.render();
      view = viewSpeedRun(course.run);
      room = course.run.room === null ? null : stage.doors[course.run.room].room.plan.name;
      if (events.includes('finish')) { outro = OUTRO_SECONDS; recordStageClear(stage.id, course.run.time); onComplete?.(); }
      else if (course.run.finished && (outro -= dt) <= 0) { status = 'finished'; course.suspendInput(true); }
    });
    const resize = () => engine.resize();
    const visibility = () => { if (document.hidden) pause(); };
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', visibility);
    engine.resize();
    levels.swap(async () => {
      try { return await createSpeedScene(engine, stage); }
      catch (error) { if (live) onFailure(error); throw error; }
    }, built => {
      course = built;
      // Idle may already have been evaluated during loading; its next step begins at readiness.
      course.scene.resetLastAnimationTimeFrame();
      status = 'playing';
      course.suspendInput(false);
      if (document.hidden) pause();
      onReady();
      stageShown();
    });
    canvas.tabIndex = -1;
    return () => {
      live = false; course = undefined; levels.unmount();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', visibility);
    };
  });
</script>

<svelte:window onkeydown={keydown} />
<canvas bind:this={canvas} tabindex="-1" data-game-entry aria-label={`${stage.title}遊戲畫面`} style="width:100vw;height:100vh;display:block"></canvas>
<UiViewport>
{#if status !== 'loading'}
  <CourseHud {stage} {view} {status} onPause={pause} onResume={resume} onRestart={restart} onExit={leave} {exitLabel} />
{/if}
</UiViewport>
{#if room && status === 'playing'}
  <div class="room-card" aria-live="polite">
    <strong>{room}</strong>
    <span>朝方塊一直推就會推動，把方塊推上藍色踏板，門就會打開。推錯了，用劍（J）打黃色拉桿重來。</span>
  </div>
{/if}
{#if status === 'loading' && isDreamStage(stage.id)}
  <DreamVeil message="望著海面，白城的幻影浮了上來…" />
{:else if isDreamStage(stage.id) && veiled}
  <!-- The dream opens out of the veil through its ring of light, where the run begins. -->
  <DreamVeil direction="out" />
{/if}

<style>
  .room-card{position:fixed;left:50%;bottom:5vh;translate:-50% 0;z-index:15;display:grid;gap:.2em;max-width:min(520px,86vw);padding:.55em 1.1em;border-radius:12px;background:#fffaf4d9;box-shadow:0 4px 18px #6a4c7a33;color:#4a3656;font:14px/1.55 var(--font-body),sans-serif;text-align:center;pointer-events:none}
  .room-card strong{font-size:1.1em;letter-spacing:.3em;color:#7b5a86}
</style>
