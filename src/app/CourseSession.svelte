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
  import { dreamMessage } from '../content/stageCatalog';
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
{#if status === 'loading' && isDreamStage(stage.id)}
  <DreamVeil message={dreamMessage(stage.id)} />
{:else if isDreamStage(stage.id) && veiled}
  <!-- The dream opens out of the veil through its ring of light, where the run begins. -->
  <DreamVeil direction="out" />
{/if}

