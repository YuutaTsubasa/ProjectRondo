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
  import { createPushRoomScene, type PushRoomScene } from '../presentation/puzzle/pushRoomScene';
  import { DREAM_ROOMS } from '../domain/puzzle/pushRoom';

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

  /**
   * A dream's rooms, built once the road is up and kept for the whole run: at a door the screen goes through the veil
   * into the room, the road waits, and out of the room's exit it comes back to the road past the door.
   */
  let rooms: Promise<PushRoomScene> | undefined, roomsBuilt: PushRoomScene | undefined, room: PushRoomScene | undefined;
  /** Which room is on screen, or null on the road; and the veil, while the screen goes through it either way. */
  let inRoom = $state<number | null>(null), crossing = $state<'in' | 'out' | null>(null);
  const VEIL_SECONDS = 900;
  const active = () => inRoom !== null && room ? room : course;
  async function enterRoom(door: number) {
    if (!rooms || !course) return;
    course.suspendInput(true); crossing = 'in';
    const [built] = await Promise.all([rooms, new Promise(r => setTimeout(r, VEIL_SECONDS))]);
    if (!course || course.run.room !== door) return;
    room = built; room.enter(stage.doors[door].room); room.scene.resetLastAnimationTimeFrame();
    inRoom = door; discardNextFrame = true; crossing = 'out';
    if (status === 'playing') room.suspendInput(false);
    setTimeout(() => { if (crossing === 'out') crossing = null; }, 1500);
  }
  async function leaveRoom() {
    if (!room || !course || inRoom === null) return;
    const seconds = room.seconds;
    room.suspendInput(true); crossing = 'in'; inRoom = null;
    course.leaveRoom(seconds); view = viewSpeedRun(course.run);
    await new Promise(r => setTimeout(r, VEIL_SECONDS));
    course.scene.resetLastAnimationTimeFrame(); discardNextFrame = true; crossing = 'out';
    if (status === 'playing') course.suspendInput(false);
    setTimeout(() => { if (crossing === 'out') crossing = null; }, 1500);
  }

  function pause() {
    // The run is over once the goal is crossed: the results are on their way.
    if (status !== 'playing' || course?.run.finished) return;
    status = 'paused'; active()?.suspendInput(true);
  }
  function resume() {
    if (status !== 'paused') return;
    // Babylon clips use wall time even while scene.render is skipped. Discard the paused gap.
    active()?.scene.resetLastAnimationTimeFrame();
    discardNextFrame = true;
    status = 'playing'; if (!crossing || crossing === 'out') active()?.suspendInput(false); canvas.focus();
  }
  function restart() {
    if (!course) return;
    discardNextFrame = true;
    room?.suspendInput(true); inRoom = null; crossing = null;
    course.scene.resetLastAnimationTimeFrame();
    course.restart(); view = viewSpeedRun(course.run); status = 'playing';
    course.suspendInput(false); canvas.focus();
  }
  function leave() { active()?.suspendInput(true); onExit?.(); }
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
      if (inRoom !== null && room) {
        if (crossing !== 'in' && room.step(dt)) leaveRoom();
        room.scene.render();
        view = { ...viewSpeedRun(course.run), time: course.run.time + room.seconds };
        return;
      }
      if (crossing === 'in') { course.scene.render(); return; }
      const events = course.step(dt);
      if (events.includes('room') && course.run.room !== null) enterRoom(course.run.room);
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
      // Built behind the road's first stretch, so the first door opens on a room that is ready.
      if (stage.doors.length) {
        rooms = createPushRoomScene(engine, canvas);
        // Finished after the stage was left, the engine is gone; the rig's own listeners still have to come off.
        rooms.then(built => { if (live) roomsBuilt = built; else try { built.dispose(); } catch { /* the scene went with the engine */ } }, error => { if (live) onFailure(error); });
      }
    });
    canvas.tabIndex = -1;
    return () => {
      live = false; course = undefined;
      // Before the engine goes: the rooms' physics have to be released while their scene is still alive.
      roomsBuilt?.dispose(); roomsBuilt = rooms = room = undefined;
      levels.unmount();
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
{#if inRoom !== null && status === 'playing'}
  <div class="room-card" aria-live="polite">
    <strong>{DREAM_ROOMS[stage.doors[inRoom].room].name}</strong>
    <span>朝方塊一直推就會推動，把方塊推上藍色踏板，門就會打開。推錯了，用劍（J）打黃色拉桿重來。</span>
  </div>
{/if}
{#if crossing}
  <DreamVeil direction={crossing} />
{/if}
{#if status === 'loading' && isDreamStage(stage.id)}
  <DreamVeil message="望著海面，白城的幻影浮了上來…" />
{:else if isDreamStage(stage.id) && veiled}
  <!-- The dream opens out of the veil through its ring of light, where the run begins. -->
  <DreamVeil direction="out" />
{/if}

<style>
  .room-card{position:fixed;left:50%;bottom:6vh;translate:-50% 0;z-index:15;display:grid;gap:.3em;max-width:min(560px,86vw);padding:.7em 1.2em;border-radius:12px;background:#fffaf4e6;box-shadow:0 4px 18px #6a4c7a33;color:#4a3656;font:15px/1.6 var(--font-body),sans-serif;text-align:center;pointer-events:none}
  .room-card strong{font-size:1.15em;letter-spacing:.3em;color:#7b5a86}
</style>
