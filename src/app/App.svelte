<script lang="ts">
 import {stageKind,type StageId} from '../domain/stage/stageIds';
 import UiViewport from '../presentation/layout/UiViewport.svelte';
  import { onDestroy, onMount, type Component } from 'svelte';
  import {backupRegionSave,hasUnloadableRegionSave,regionStorage,inspectRegionSave} from './regionSave';
  import InputLayer from '../presentation/input/InputLayer.svelte';
  import FrontDoor from '../presentation/menu/FrontDoor.svelte';
  import { stepFrontDoor, type FrontDoorAction, type FrontDoorPhase } from './frontDoor';
  import { loadGameSession, type GameEntry } from './loadGameSession';
  import {readHero,writeHero} from './heroSave';
  import {setPlayerHero} from '../presentation/babylon/playerModel';
  import {heroChoice} from '../presentation/menu/heroChoice.svelte';

  import { createMenuMusic, type MenuMusic } from '../presentation/audio/menuMusic';

  let menuMusic: MenuMusic | undefined;
  onMount(() => {
    menuMusic = createMenuMusic();
    return () => menuMusic?.dispose();
  });
  $effect(() => {
    const active = phase !== 'loading' && phase !== 'game';
    menuMusic?.setTitleScreen(phase === 'title');
    menuMusic?.setActive(active);
  });

  let entry: GameEntry = 'region';
  let selectedStage=$state<StageId>('course');
  let freshStart = $state(false);
  const initialSave = inspectRegionSave(regionStorage());
  // Every level and portrait loads the knight the saved journey plays as; set before any of them mounts.
  heroChoice.saved = readHero(regionStorage());
  setPlayerHero(heroChoice.saved);
  let saveAvailable = $state(initialSave.available);
  let saveProgress = $state(initialSave.progress);
  let menuError = $state('');
  let phase = $state<FrontDoorPhase>('title');
  let Game = $state<Component<{ onReady: () => void; onFailure: (error: unknown) => void; onExit?: () => void; freshStart?: boolean;stageId?:string }>>();
  let gameHost = $state<HTMLDivElement>();
  $effect(() => {
    if (phase !== 'game') return;
    const timer = setTimeout(() => {
      const entry = gameHost?.querySelector<HTMLElement>('[role=dialog][aria-modal=true] button')
        ?? gameHost?.querySelector<HTMLElement>('button[data-game-entry]')
        ?? gameHost?.querySelector<HTMLElement>('[data-game-entry]')
        ?? gameHost?.querySelector<HTMLElement>('canvas,button');
      entry?.focus();
    }, 0);
    return () => clearTimeout(timer);
  });
  let live = true;
  onDestroy(() => { live = false; });

  function fail(error: unknown) {
    if (!live || phase !== 'loading') return;
    console.error('Game startup failed:', error);
    Game = undefined;
    phase = stepFrontDoor(phase, 'fail');
  }

  async function load() {
    try {
      const loaded = await loadGameSession(entry);
      if (live && phase === 'loading') Game = loaded.default;
    } catch (error) { fail(error); }
  }

  function selectStage(id:StageId){selectedStage=id;act(stageKind(id));}

  function act(action: FrontDoorAction) {
    const next = stepFrontDoor(phase, action);
    if (next === phase) return;
    if (phase !== 'loading' && phase !== 'game') void menuMusic?.unlock();
    menuError='';
    const save=inspectRegionSave(regionStorage());
    saveAvailable=save.available;saveProgress=save.progress;
    if(action==='continue'&&!saveAvailable)return;
    if(action==='confirm-new'){
      if(!backupRegionSave(regionStorage())){menuError='無法保留目前的存檔，尚未開始新旅程。請確認瀏覽器儲存空間後再試。';return;}
      const hero=heroChoice.picked??heroChoice.saved;
      if(!writeHero(regionStorage(),hero)){menuError='無法記下選擇的騎士，尚未開始新旅程。請確認瀏覽器儲存空間後再試。';return;}
      heroChoice.saved=hero;heroChoice.picked=null;setPlayerHero(hero);
      freshStart=true;
    }
    if(action==='town'&&hasUnloadableRegionSave(regionStorage())&&!backupRegionSave(regionStorage())){menuError='無法保留目前的存檔，尚未進入白色王城。請確認瀏覽器儲存空間後再試。';return;}
    if(action==='continue'||action==='town')freshStart=false;
    if (action === 'town') entry = 'region';
    if (action === 'palace') entry = 'palace';
    if (action === 'course') entry = 'course';
    if (action === 'start'||action==='confirm-new'||action==='continue') entry = 'region';
    if (action === 'leave') Game = undefined;
    phase = next;
    if (phase === 'loading') void load();
  }
</script>

<InputLayer/>

{#if Game}
  <div bind:this={gameHost} class="game-session" class:preparing={phase !== 'game'} inert={phase !== 'game'}>
    <Game {freshStart} stageId={selectedStage} onReady={() => act('ready')} onFailure={fail} onExit={() => act('leave')} />
  </div>
{/if}
{#if phase !== 'game'}
  <UiViewport layer={100}><FrontDoor {phase} {saveAvailable} {saveProgress} {menuError} onAction={act} onStageSelect={selectStage} /></UiViewport>
{/if}

<style>
  .game-session { position:fixed; inset:0; }
  .preparing { visibility:hidden; }
  .game-session:not(.preparing) { animation:reveal-game .5s ease-out both; }
  @keyframes reveal-game { from { opacity:0; } to { opacity:1; } }
  @media (prefers-reduced-motion:reduce) { .game-session:not(.preparing) { animation:none; } }
</style>
