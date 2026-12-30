<script lang="ts">
 import {onMount} from 'svelte';
 import {dashOffered} from '../presentation/input/deviceInput';
 import {Engine} from '@babylonjs/core/Engines/engine';
 import {createLevelSwap} from './levelSwap';
 import {waitForRegionReadiness} from './regionReadiness';
 import {createRegionScene,type RegionScene} from '../presentation/region/regionScene';
 import type {RegionPoint} from '../domain/region/regionObjectives';
 import {compassHeading} from '../presentation/hud/hudNavigation';
 import type {SoundCue} from '../domain/audio/soundCue';
 import type {VolleyState} from '../presentation/region/beachVolleyball';
 import type {FishingView} from '../presentation/region/coveFishing';
 import type {OpeningPhase,LessonSample} from '../domain/story/opening';
 import type {LetterTown} from '../domain/post/letterRound';
 import type {MinigameId,MinigameResult} from '../domain/minigames/minigame';
 import type {RideView} from '../presentation/railway/islandRailway';
 import type {Verdict} from '../domain/minigames/inspection';
 import type {TownGameHud} from '../presentation/region/townGames/townGame';
 let {paused,dash=true,telescope=null,volleyball=false,onVolley,fishing=false,onFish,inspecting=false,onVerdict,townGame=null,onTownHud,onTownResult,letters=[],targetId=null,spawn,spawnFacing,opening=null,onVoyage,onKnight,onReady,onFailure,onPosition,onPause,onHeading,onPlayerHeading,onRide}:{/** What the player is doing on the island railway; null off it. */onRide?:(ride:RideView|null)=>void;paused:boolean;/** The overworld dash; off during a timed letter round, whose par is a run. */dash?:boolean;telescope?:number|null;volleyball?:boolean;onVolley?:(state:VolleyState)=>void;fishing?:boolean;onFish?:(view:FishingView)=>void;/** The inspection in 白石藏品館's gallery is being walked. */inspecting?:boolean;onVerdict?:(verdict:Verdict)=>void;/** A town's game being played in its arena. */townGame?:MinigameId|null;onTownHud?:(hud:TownGameHud)=>void;onTownResult?:(result:MinigameResult)=>void;letters?:readonly RegionPoint[];targetId?:string|null;spawn?:RegionPoint;spawnFacing?:{x:number;z:number};/** Where the journey's opening is, while it is being played. */opening?:OpeningPhase|null;onVoyage?:(seconds:number)=>void;onKnight?:(sample:LessonSample,dt:number)=>void;onReady:()=>void;onFailure:(error:unknown)=>void;onPosition:(position:RegionPoint,label:string)=>void;onPause:()=>void;onHeading?:(heading:number)=>void;onPlayerHeading?:(heading:number)=>void}=$props();
 let canvas:HTMLCanvasElement;
 let region:RegionScene|undefined;
 let lastPaused:boolean|undefined,discardNextFrame=true;
 function reportPlayerHeading(){
  if(!region||!onPlayerHeading)return;
  // Domain facing is world X/Z (stored as x/y).
  const facing=region.player.motion.facing;
  onPlayerHeading(compassHeading(facing.x,facing.y));
 }
 function syncPause(){
  if(!region||paused===lastPaused)return;
  lastPaused=paused;region.suspendInput(paused);region.scene.resetLastAnimationTimeFrame();discardNextFrame=true;
  if(!paused)canvas.focus();
 }
 $effect(()=>{paused;syncPause();});
 $effect(()=>{const target=targetId;region?.setObjective(target);});
 $effect(()=>{const through=telescope;region?.lookThrough(through);});
 $effect(()=>{const on=volleyball;region?.playVolleyball(on&&onVolley?onVolley:null);});
 $effect(()=>{const on=fishing;region?.fish(on&&onFish?onFish:null);});
 $effect(()=>{const on=inspecting;region?.inspect(on&&onVerdict?onVerdict:null);});
 $effect(()=>{const doors=letters;region?.showLetters(doors);});
 $effect(()=>{const id=townGame;region?.playTownGame(id,id?{hud:hud=>onTownHud?.(hud),finish:result=>onTownResult?.(result)}:null);});
 const sail=(phase:OpeningPhase|null)=>region?.sailIn(phase==='voyage'?seconds=>onVoyage?.(seconds):null);
 const watch=(phase:OpeningPhase|null)=>region?.watchKnight(phase==='lessons'?(sample,dt)=>onKnight?.(sample,dt):null);
 $effect(()=>{const phase=opening;sail(phase);watch(phase);});
 $effect(()=>{const on=dash;if(region)region.player.dashAllowed=on;dashOffered.set(on);return()=>dashOffered.set(true);});
 /** The houses and the walk grid a letter round is planned on, once the city is built. */
 export function letterTown():LetterTown|null{return region?{homes:region.homes,grid:region.walkGrid}:null;}
 /** Seconds of play, which stop while the world is paused. */
 export function playTime():number{return region?.playTime()??0;}
 export function galleryReady():boolean{return region?.galleryReady()??false;}
 export function restartVolleyball(){region?.restartVolleyball();}
 /** Sits down on the train's seat at hand, or gets up. */
 export function useSeat(){region?.useSeat();if(region)onRide?.(region.ride());}
 export function restartTownGame(){region?.restartTownGame();}
 export function reset(){region?.reset();region?.scene.resetLastAnimationTimeFrame();discardNextFrame=true;}
 export function playCue(cue:SoundCue){region?.audio.play(cue);}
 export function teleport(point:RegionPoint,facing:{x:number;z:number}){region?.teleport(point,facing);region?.scene.resetLastAnimationTimeFrame();discardNextFrame=true;}
 onMount(()=>{
  let live=true,engine:Engine;
  const readinessAbort=new AbortController();
  try{engine=new Engine(canvas,true,{preserveDrawingBuffer:import.meta.env.DEV,stencil:true});}catch(error){onFailure(error);return;}
  const levels=createLevelSwap<RegionScene>({disposeEngine:()=>engine.dispose(),onShown:()=>{canvas.tabIndex=-1;}});
  let reportSeconds=0,resizePending=false;
  engine.runRenderLoop(()=>{
   if(!region)return;
   if(document.hidden){region.suspendInput(true);discardNextFrame=true;onPause();return;}
   syncPause();if(paused)return;
   if(resizePending){engine.resize();resizePending=false;}
   if(discardNextFrame){discardNextFrame=false;region.scene.resetLastAnimationTimeFrame();return;}
   region.scene.render();reportSeconds+=engine.getDeltaTime()/1000;
   if(reportSeconds>=.1){reportSeconds=0;const p=region.player.capsulePosition();onRide?.(region.ride());onPosition({x:p.x,y:p.y,z:p.z},region.getLocationLabel());reportPlayerHeading();if(onHeading){const f=region.follow.planarBasis().forward;onHeading(compassHeading(f.x,f.z));}}
  });
  // Resizing the WebGL backing buffer clears its frozen pixels. During AVG/modals, let CSS
  // stretch that frame; resize the buffer on resume without taking a paused physics step.
  const resize=()=>{if(region&&paused){resizePending=true;return;}engine.resize();resizePending=false;};
  const hidden=()=>{if(document.hidden){region?.suspendInput(true);discardNextFrame=true;onPause();}};
  window.addEventListener('resize',resize);document.addEventListener('visibilitychange',hidden);resize();
  levels.swap(async()=>{
   let built:RegionScene|undefined;
   try{built=await createRegionScene(engine,canvas,spawn,spawnFacing,opening&&{voyage:opening==='voyage'});built.suspendInput(true);built.setObjective(targetId);await waitForRegionReadiness(built.scene,readinessAbort.signal);return built;}
   catch(error){built?.dispose();if(live)onFailure(error);throw error;}
  },built=>{
   region=built;built.player.dashAllowed=dash;built.setObjective(targetId);built.showLetters(letters);sail(opening);watch(opening);
   // Establish the AVG backdrop before onReady can pause the first visible frame.
   built.suspendInput(true);built.scene.resetLastAnimationTimeFrame();built.scene.render();
   lastPaused=undefined;syncPause();
   const p=built.player.capsulePosition();onPosition({x:p.x,y:p.y,z:p.z},built.getLocationLabel());reportPlayerHeading();
   if(document.hidden)onPause();onReady();
  });
  canvas.tabIndex=-1;
  return()=>{live=false;region=undefined;levels.unmount();readinessAbort.abort();window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',hidden);};
 });
</script>
<canvas bind:this={canvas} tabindex="-1" data-game-entry aria-label="白潮原野遊戲畫面" style="width:100vw;height:100vh;display:block"></canvas>
