<script lang="ts">
 import {onMount} from 'svelte';
 import {REGION_PLACES,regionHeight,REGION_SPAWN} from '../../src/domain/region/regionLayout';
 import type {RegionPoint} from '../../src/domain/region/regionObjectives';
 import {PARLOR_RETURN,PARLOR_HOST,PARLOR_EXIT,fromParlorRoom} from '../../src/domain/town/mahjongParlor';
 import {COURT_ENTRY,COURT_FLOOR} from '../../src/domain/volleyball/beachCourt';
 import {FISHING_SPOT,JETTY_DECK_Y} from '../../src/domain/fishing/jetty';
 import {FISH} from '../../src/domain/fishing/fishing';
 import type {FishingView} from '../../src/presentation/region/coveFishing';
 import {CELLAR_END_Z,GALLERY_RETURN,LOBBY_FROM_BELOW,PASSAGE,fromCellar,fromLobby} from '../../src/domain/town/gallery';
 import {leaveRoom,startInspection,type Verdict} from '../../src/domain/minigames/inspection';
 import {POST_OFFICE} from '../../src/domain/post/postOffice';
 import {GUIDE_SPOT,VOYAGE_SECONDS,type LessonSample,type OpeningPhase} from '../../src/domain/story/opening';
 import type {MinigameId,MinigameResult} from '../../src/domain/minigames/minigame';
 import type {LetterTown} from '../../src/domain/post/letterRound';
 let {paused,townGame=null,onTownResult,telescope=null,volleyball=false,fishing=false,onFish,inspecting=false,onVerdict,letters=[],targetId=null,spawn=REGION_SPAWN,spawnFacing,opening=null,onVoyage,onKnight,onReady,onFailure,onPosition,onPause}:{paused:boolean;townGame?:MinigameId|null;onTownResult?:(result:MinigameResult)=>void;telescope?:number|null;volleyball?:boolean;fishing?:boolean;onFish?:(view:FishingView)=>void;inspecting?:boolean;onVerdict?:(verdict:Verdict)=>void;letters?:readonly RegionPoint[];targetId?:string|null;spawn?:RegionPoint;spawnFacing?:{x:number;z:number};opening?:OpeningPhase|null;onVoyage?:(seconds:number)=>void;onKnight?:(sample:LessonSample,dt:number)=>void;onReady:()=>void;onFailure:(e:unknown)=>void;onPosition:(p:RegionPoint,label:string)=>void;onPause:()=>void}=$props();
 export function reset(){onPosition(REGION_SPAWN,'白色王城');}
 export function playCue(){}
 export function galleryReady(){return !document.documentElement.hasAttribute('data-gallery-late');}
 let walk=startInspection();
 $effect(()=>{if(inspecting)walk=startInspection();});
 /** Leaves the room the right way, or the wrong one. */
 function leave(rightly:boolean){const verdict=leaveRoom(walk,walk.original||(walk.change===null)===rightly?'on':'back',()=>.3);walk=verdict.next;onVerdict?.(verdict);}
 export function restartVolleyball(){}
 let townRestarts=$state(0);
 export function restartTownGame(){townRestarts++;}
 let catches=0;
 /** Four doors well apart on the quay's level, joined by straight walks. */
 const town:LetterTown={homes:[{x:-30,z:0},{x:30,z:60},{x:-30,z:120},{x:30,z:180}],grid:{nearest:(x,z)=>[x,z],heightAt:()=>2,path:(a,b)=>[a,b]}};
 export function letterTown(){return town;}
 let played=0;
 /** Each reading is a second later, as if the knight walked between them. */
 export function playTime(){return played++;}
 const still={planarSpeed:0,verticalSpeed:0,airborne:false,airJumped:false,swordSeconds:null,dashing:false};
 /** Every lesson's move, one after another. */
 function practise(){
  const up={...still,airborne:true,verticalSpeed:5};
  for(const sample of [still,up,still,up,{...up,airJumped:true},still,{...still,swordSeconds:.1},still,{...still,swordSeconds:.1},{...still,dashing:true,planarSpeed:60},still])onKnight?.(sample,1);
 }
 let teleported=$state<{point:RegionPoint;facing:{x:number;z:number}}|null>(null);
 export function teleport(point:RegionPoint,facing:{x:number;z:number}){teleported={point,facing};onPosition(point,'teleported');}
 onMount(()=>{onPosition(spawn,'白色王城');if(!document.documentElement.hasAttribute('data-defer-region-ready'))onReady();});
</script>
<div data-town-game={townGame??''} data-town-restarts={townRestarts} data-world-paused={paused} data-opening={opening??''} data-telescope={telescope??''} data-volleyball={volleyball} data-fishing={fishing} data-inspecting={inspecting} data-letters={JSON.stringify(letters)} data-target={targetId??''} data-teleport={JSON.stringify(teleported)} data-spawn={JSON.stringify(spawn)} data-spawn-facing={JSON.stringify(spawnFacing??null)}><button onclick={onReady}>fixture world ready</button><button onclick={()=>onTownResult?.({score:100,grade:'B',line:'fixture'})}>fixture town game over</button><canvas data-game-entry></canvas>{#each REGION_PLACES as place}<button onclick={()=>onPosition({x:place.x,y:regionHeight(place.x,place.z)+1.3,z:place.z},place.name)}>fixture {place.id}</button>{/each}<button onclick={()=>onFailure(new Error('world failed'))}>fixture world fail</button><button onclick={()=>onPosition({x:14,y:20,z:-135},'airborne')}>fixture airborne</button><button onclick={onPause}>fixture hidden</button><button onclick={()=>onVoyage?.(VOYAGE_SECONDS)}>fixture arrive</button><button onclick={()=>onPosition({x:GUIDE_SPOT.x,y:GUIDE_SPOT.y+1.2,z:GUIDE_SPOT.z-1},'港口碼頭')}>fixture guide</button><button onclick={practise}>fixture practise</button><button onclick={()=>onPosition({x:COURT_ENTRY.x,y:COURT_FLOOR+1,z:COURT_ENTRY.z},'潮音沙灘')}>fixture court</button><button onclick={()=>onPosition({x:FISHING_SPOT.x,y:JETTY_DECK_Y+1.2,z:FISHING_SPOT.z},'潮音海灣')}>fixture jetty</button><button onclick={()=>onFish?.({phase:'caught',power:0,tension:0,distance:0,running:false,fish:{species:FISH[4],size:52},catches:++catches})}>fixture catch</button><button onclick={()=>onPosition({x:-42,y:47.25,z:309.3},'北眺望台')}>fixture telescope</button><button onclick={()=>onPosition({x:POST_OFFICE.x-1,y:POST_OFFICE.y+1.2,z:POST_OFFICE.z},'南門街')}>fixture post</button><button onclick={()=>{const door=letters[0];if(door)onPosition({x:door.x,y:door.y+1.2,z:door.z},'王城');}}>fixture next letter</button><button onclick={()=>onPosition(GALLERY_RETURN,'南門街')}>fixture gallery door</button><button onclick={()=>onPosition(LOBBY_FROM_BELOW,'白石藏品館')}>fixture gallery desk</button><button onclick={()=>onPosition(fromLobby({x:0,y:1.2,z:-6}),'白石藏品館')}>fixture gallery exit</button><button onclick={()=>onPosition(fromCellar({x:-PASSAGE.across,y:1.2,z:-CELLAR_END_Z+1.5}),'白石藏品館')}>fixture gallery stairs</button><button onclick={()=>leave(true)}>fixture room right</button><button onclick={()=>leave(false)}>fixture room wrong</button><button onclick={()=>onPosition(PARLOR_RETURN,'白石街')}>fixture parlor door</button><button onclick={()=>onPosition(fromParlorRoom({x:PARLOR_HOST.x-1.2,y:1.2,z:PARLOR_HOST.z}),'白石台麻館')}>fixture parlor host</button><button onclick={()=>onPosition(fromParlorRoom({x:PARLOR_EXIT.x,y:1.2,z:PARLOR_EXIT.z}),'白石台麻館')}>fixture parlor exit</button></div>
