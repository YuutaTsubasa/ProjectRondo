<script lang="ts">
 import {getActivityHost} from '../content/activityHosts';
 import {isDreamStage,isStageId,stageKind,type StageId} from '../domain/stage/stageIds';
 import DreamVeil from '../presentation/speed/DreamVeil.svelte';
 import {dreamMessage,getStageInfo} from '../content/stageCatalog';
 import {readStageBest} from './stageRecords';
 import UiViewport from '../presentation/layout/UiViewport.svelte';
 import {onDestroy,onMount,tick,untrack} from 'svelte';
 import ExpeditionIntro from '../presentation/region/ExpeditionIntro.svelte';
 import LoadingPage from '../presentation/menu/LoadingPage.svelte';
 import PauseScreen from '../presentation/menu/PauseScreen.svelte';
 import RegionWorld from './RegionWorld.svelte';
 import CourseSession from './CourseSession.svelte';
 import PalaceSession from './PalaceSession.svelte';
 import RegionHud from '../presentation/region/RegionHud.svelte';
 import TelescopeOverlay from '../presentation/region/TelescopeOverlay.svelte';
 import VolleyballOverlay from '../presentation/region/VolleyballOverlay.svelte';
 import {createPlayAgainGate} from '../domain/minigames/playAgain';
 import type {VolleyState} from '../presentation/region/beachVolleyball';
 import {nearBeachCourt} from '../domain/volleyball/beachCourt';
 import FishingOverlay from '../presentation/region/FishingOverlay.svelte';
 import type {RideView} from '../presentation/railway/islandRailway';
 import type {FishingView} from '../presentation/region/coveFishing';
 import {nearFishingSpot} from '../domain/fishing/jetty';
 import {logCatch} from '../domain/fishing/fishing';
 import {readFishingLog,writeFishingLog} from './fishingSave';
 import LetterRoundOverlay from '../presentation/region/LetterRoundOverlay.svelte';
 import LetterResultCard from '../presentation/region/LetterResultCard.svelte';
 import LetterPlanSheet from '../presentation/region/LetterPlanSheet.svelte';
 import {POST_OFFICE} from '../domain/post/postOffice';
 import {OFFICES,officeAt,officeById,parcelsAt,deliverParcel,joinNetwork,logParcel,type Office,type Parcel,type ParcelResult} from '../domain/post/crossMail';
 import {readMailLog,writeMailLog} from './mailSave';
 import {readMinigameLog,writeMinigameLog} from './minigameSave';
 import {logMinigame,minigameAt,type MinigameResult,type MinigameSpot} from '../domain/minigames/minigame';
 import TownGameOverlay from '../presentation/region/TownGameOverlay.svelte';
 import type {TownGameHud} from '../presentation/region/townGames/townGame';
 import {TOWNS} from '../domain/continent/continent';
 import {townHomes,townWalkGrid} from '../domain/continent/towns';
 import ParcelOverlay from '../presentation/region/ParcelOverlay.svelte';
 import {formatLetterTime} from '../presentation/region/letterTime';
 import {deliverLetter,finishLetterRound,letterAt,lettersForRound,lettersLeft,logLetterRound,nearestLetter,planLetterRound,seededRandom,type LetterResult,type LetterRound,type LetterTown} from '../domain/post/letterRound';
 import {readLetterLog,writeLetterLog} from './postSave';
 import RegionMap from '../presentation/region/RegionMap.svelte';
 import InformationDialog from '../presentation/menu/InformationDialog.svelte';
 import MahjongTable from '../presentation/parlor/MahjongTable.svelte';
 import DialogueOverlay from '../presentation/dialogue/DialogueOverlay.svelte';
 import {createDialogueSession,type DialogueSession} from '../presentation/dialogue/dialogueSession.svelte';
 import {REGION_VISTAS,completeRegionExpedition,discoverRegionSite,isRegionExpedition,regionExpeditionDone} from '../domain/region/regionProgress';
 import {REGION_MAP_PLACES,REGION_INTERACTION_PLACES,REGION_SPAWN,regionHeight,isOverworldStage,type OverworldStageId,type RegionPlaceId} from '../domain/region/regionLayout';
 import {explorationObjective,nearbyRegionPlace,type RegionPoint} from '../domain/region/regionObjectives';
 import {nearbyTelescope} from '../domain/city/telescopes';
 import {readRegionSave,writeRegionSave,regionStorage} from './regionSave';
 import {readParlorTalks,writeParlorTalks} from './parlorSave';
 import {parlorStories,parlorStoryChapter} from '../content/parlorStory';
 import {PARLOR_ENTRANCE,PARLOR_RETURN,PARLOR_RETURN_FACING,PARLOR_ARRIVAL,PARLOR_ARRIVAL_FACING,PARLOR_NAME,toParlorRoom,nearbyParlorSpot,parlorTalk,type ParlorTalkId} from '../domain/town/mahjongParlor';
 import InspectionOverlay from '../presentation/region/InspectionOverlay.svelte';
 import {CELLAR_ARRIVAL,CELLAR_FACING,GALLERY_ENTRANCE,GALLERY_NAME,GALLERY_RETURN,GALLERY_RETURN_FACING,LOBBY_ARRIVAL,LOBBY_FACING,LOBBY_FROM_BELOW,atStairs,indoorsAt,nearbyLobbySpot,toCellar,toLobby} from '../domain/town/gallery';
 import {CHANGES,CHANGE_IDS,ROOMS_TO_PASS,logVerdict,startInspection,type Verdict} from '../domain/minigames/inspection';
 import {readInspectionLog,writeInspectionLog} from './inspectionSave';
 import type {SoundCue} from '../domain/audio/soundCue';
 import OpeningOverlay from '../presentation/region/OpeningOverlay.svelte';
 import {GUIDE_SPOT,LANDING,LANDING_FACING,LESSONS,VOYAGE_SECONDS,lessonsOver,nearGuide,startLessons,stepLessons,voyageLine,type LessonSample,type OpeningPhase} from '../domain/story/opening';
 import {GUIDE_NAME,openingChapter,openingTalk,type OpeningTalkId} from '../content/openingStory';
 import {readOpening,writeOpening} from './openingSave';
 import {readHero} from './heroSave';
 /** Each half of a door fade; reduced motion cuts straight through. */
 const DOOR_FADE_MS=280,THANKS_MS=600;
 let {onReady,onFailure,onExit,freshStart=false}:{freshStart?:boolean;onReady:()=>void;onFailure:(error:unknown)=>void;onExit?:()=>void}=$props();
 const storage=regionStorage(),loaded=untrack(()=>readRegionSave(freshStart?undefined:storage));
 /** A new journey begins on the boat; one left before the opening was over takes it up again on the quay. Reduced motion lands at once. */
 const calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
 let opening=$state<OpeningPhase|null>(untrack(()=>freshStart?(calm?'ashore':'voyage'):readOpening(storage)==='started'?'ashore':null));
 const saved=untrack(()=>freshStart?{...loaded,position:{...LANDING}}:loaded),hadOpening=untrack(()=>opening!==null);
 let voyageSeconds=$state(0),lessons=$state.raw(startLessons()),openingLine=$state<OpeningTalkId|null>(null);
 let progress=$state(saved.progress),position=$state<RegionPoint>(saved.position),spawn=$state<RegionPoint>(saved.position);
 let safePosition:RegionPoint={...saved.position};
 let mode=$state<'world'|StageId>('world'),loading=$state(true),waking=$state(false),wakeTimer:ReturnType<typeof setTimeout>|undefined,epoch=$state(0),readySent=$state(false);
 let mapFromIntroduction=$state(false);
 let modal=$state<'map'|'paused'|'expedition'|'parlor'|'mahjong'|'post'|'post-plan'|'post-result'|'parcel-result'|'gallery'|'gallery-done'|null>(null),pendingExpedition=$state<OverworldStageId>('town-1');
 /** The telescope being looked through. Not a modal: the world it shows goes on. */
 let telescope=$state<number|null>(null);
 /** A beach volleyball match in progress, and its score. Like the telescope, not a modal. */
 const volleyAgain=createPlayAgainGate(),townAgain=createPlayAgainGate();
 let volleyball=$state(false),volleyState=$state<VolleyState|null>(null);
 /** Fishing off the cove's jetty, its gauges, and everything caught so far. */
 let ride=$state<RideView|null>(null);
 let fishing=$state(false),fishView=$state<FishingView|null>(null),fishNews=$state(''),fishCatches=0;
 let fishLog=$state(untrack(()=>readFishingLog(freshStart?undefined:storage)));
 /** 白石郵政's letter round: the letters out and the clock, which reads the world's play time. Not a modal: the player walks the city with them. */
 let round=$state<LetterRound|null>(null),roundClock=$state(0),roundStarted=$state(false),roundStartedAt=0,roundTicker:ReturnType<typeof setInterval>|undefined;
 let letterResult=$state<{result:LetterResult;names:string[];record:boolean}|null>(null);
 let letterLog=$state(untrack(()=>readLetterLog(freshStart?undefined:storage)));
 /** The post network between towns, the counter whose menu is open, and the office the letter round set out from. */
 let mailLog=$state(untrack(()=>readMailLog(freshStart?undefined:storage))),counter=$state<Office>(officeById('white-city')),roundOffice=$state<Office>(officeById('white-city')),offerSeed=$state(0);
 /** A parcel being carried to another town's office, and its clock. Like a letter round, not a modal: the player runs the roads with it. */
 let parcel=$state<Parcel|null>(null),parcelClock=$state(0),parcelStartedAt=0,parcelTicker:ReturnType<typeof setInterval>|undefined;
 let parcelResult=$state<{result:ParcelResult;record:boolean}|null>(null);
 /** The towns' games: the one being played, and the book of best scores. */
 let townGame=$state<MinigameSpot|null>(null),townHud=$state<TownGameHud|null>(null),townResult=$state<{result:MinigameResult;record:boolean}|null>(null),minigameLog=$state(untrack(()=>readMinigameLog(freshStart?undefined:storage)));
 /** The inspection of 白石藏品館's gallery: whether it is being walked, the room it is at, the last answer, and the keeper's book. */
 let inspecting=$state(false),room=$state.raw(startInspection()),answer=$state.raw<{text:string;detail:string;good:boolean;key:number}|null>(null),inspectionLog=$state.raw(untrack(()=>readInspectionLog(freshStart?undefined:storage)));
 let heading=$state(0);
 let playerHeading=$state(180);
 let error=$state(''),locationLabel=$state('白色王城'),notice=$state(''),saveWarning=$state(false);
 let dialogueId=$state<ParlorTalkId|null>(null),dialogue=$state<DialogueSession>();
 let tracked=$state<RegionPlaceId|null>(null),world=$state<{reset:()=>void;playCue:(cue:SoundCue)=>void;teleport:(point:RegionPoint,facing:{x:number;z:number})=>void;restartVolleyball:()=>void;restartTownGame:()=>void;useSeat:()=>void;letterTown:()=>LetterTown|null;playTime:()=>number;galleryReady:()=>boolean}>();
 let parlorTalks=untrack(()=>readParlorTalks(freshStart?undefined:storage)),fading=$state(false),fadeTimer:ReturnType<typeof setTimeout>|undefined,thanksTimer:ReturnType<typeof setTimeout>|undefined;
 let noticeTimer:ReturnType<typeof setTimeout>|undefined,lastSavedAt=0,live=true;
 // The rooms behind the doors are part of the region world; being inside one is a matter of position, not mode.
 const inside=$derived(mode==='world'?indoorsAt(position):undefined),indoors=$derived(!!inside);
 const nearby=$derived(mode==='world'&&!indoors?nearbyRegionPlace(position,REGION_INTERACTION_PLACES,regionHeight):undefined);
 const nearDoor=$derived(mode==='world'&&!indoors&&!!nearbyRegionPlace(position,[PARLOR_ENTRANCE],regionHeight));
 const nearTelescope=$derived(mode==='world'&&!indoors?nearbyTelescope(position):undefined);
 const nearGallery=$derived(mode==='world'&&!indoors&&!!nearbyRegionPlace(position,[GALLERY_ENTRANCE],regionHeight));
 // Maps and the HUD place the player at the street door, not at the far-off room.
 const mapPosition=$derived(inside==='parlor'?PARLOR_RETURN:inside?GALLERY_RETURN:position);
 const lobbySpot=$derived(inside==='lobby'?nearbyLobbySpot(toLobby(position)):undefined);
 const byStairs=$derived(inside==='cellar'&&atStairs(toCellar(position)));
 const parlorSpot=$derived(inside==='parlor'?nearbyParlorSpot(toParlorRoom(position)):undefined);
 // A save at a door resumes the way leaving does.
 const spawnFacing=$derived(Math.hypot(spawn.x-GALLERY_RETURN.x,spawn.z-GALLERY_RETURN.z)<.5?GALLERY_RETURN_FACING:Math.hypot(spawn.x-PARLOR_RETURN.x,spawn.z-PARLOR_RETURN.z)<.5?PARLOR_RETURN_FACING:hadOpening&&Math.hypot(spawn.x-LANDING.x,spawn.z-LANDING.z)<.5?LANDING_FACING:undefined);
 const paused=$derived(loading||fading||!!dialogue||modal!==null||!!error);
 const guideHere=$derived((opening==='ashore'||opening==='report')&&mode==='world'&&!indoors&&nearGuide(position));
 const openingGuide=$derived(opening==='ashore'||opening==='report'?{name:`${GUIDE_NAME}身邊`,x:GUIDE_SPOT.x,z:GUIDE_SPOT.z,instruction:opening==='report'?'回報練習結果':'靠近後交談'}:null);
 const openingObjective=$derived(opening==='lessons'?{title:'活動筋骨',instruction:`跟著提示練習 · ${Math.min(lessons.index+1,LESSONS.length)}/${LESSONS.length}`}:null);
 const objective=$derived(openingObjective?{title:openingObjective.title,detail:openingObjective.instruction}:openingGuide?{title:`前往${openingGuide.name}`,detail:openingGuide.instruction}:opening?{title:'前往白城港口',detail:'船正要靠岸。'}:explorationObjective);
 const nearCourt=$derived(mode==='world'&&!indoors&&nearBeachCourt(position.x,position.z));
 const nearJettyEnd=$derived(mode==='world'&&!indoors&&nearFishingSpot(position.x,position.z));
 const office=$derived(mode==='world'&&!indoors&&!round?officeAt(position):undefined);
 const gameSpot=$derived(mode==='world'&&!indoors&&!round?minigameAt(position.x,position.z):undefined);
 const letterHere=$derived(round&&mode==='world'?letterAt(round,position):undefined);
 const pendingDoors=$derived(round?round.addresses.filter((_,i)=>!round!.delivered.includes(i)):parcel?[officeById(parcel.to).counter]:[]);
 const nextLetter=$derived(round?nearestLetter(round,position.x,position.z):undefined);
 const letterGuide=$derived(nextLetter?{name:nextLetter.name,x:nextLetter.x,z:nextLetter.z,instruction:'投遞信件'}:parcel?{name:officeById(parcel.to).name,x:officeById(parcel.to).counter.x,z:officeById(parcel.to).counter.z,instruction:'交付包裹'}:null);
 const parcelOffers=$derived(modal==='post'&&!parcel?parcelsAt(counter.id,mailLog.network,seededRandom(offerSeed)):[]);
 const postOffer=$derived(parcel?`你正帶著寄往${officeById(parcel.to).name}的包裹（${parcel.goods}）。送到那裡的櫃台才算完成；要退回的話，包裹不會計入紀錄。`:`今天有 ${lettersForRound(letterLog.rounds)} 封信要送到${counter.town}的人家。領信後先看路線單，按「出發」才開始計時；路線越順，評價和郵資越高。${parcelOffers.length?'　也有寄往其他城鎮郵局的包裹：領取後立即計時，走大路衝刺最快。':'　到過其他城鎮的郵局後，這裡也會有寄往那裡的包裹。'}${letterLog.rounds||mailLog.parcels?`　已送 ${letterLog.rounds} 輪信 · ${mailLog.parcels} 件包裹 · 累計郵資 ${letterLog.pay+mailLog.pay}`:''}`);
 const prompt=$derived(ride?(ride.seat==='sit'?'坐下 · 看風景':ride.seat==='stand'?'起身':''):round&&letterHere!==undefined?`投遞信件 · ${round.addresses[letterHere].name}`:guideHere?`交談 · ${GUIDE_NAME}`:office?`${parcel?.to===office.id?'交付包裹':'郵局'} · ${office.name}`:gameSpot?`遊玩 · ${gameSpot.name}`:nearCourt?'打排球 · 潮音沙灘':nearJettyEnd?'釣魚 · 潮音海灣':parlorSpot==='host'?'交談 · 一目元':parlorSpot==='exit'?'離開 · 南門街':nearDoor?`進入 · ${PARLOR_NAME}`:lobbySpot==='keeper'?'交談 · 館員':lobbySpot==='exit'?'離開 · 南門街':byStairs?'上樓 · 回櫃台':nearGallery?`進入 · ${GALLERY_NAME}`:nearTelescope!==undefined?`觀看 · ${nearTelescope===2?'海上':'港口'}`:!nearby?'':nearby.kind==='vista'?`記錄風景 · ${nearby.name}`:`交談 · ${getActivityHost(nearby.id)?.name??nearby.name} · ${nearby.name}`);
 // The talk count is saved with the region, so NEW GAME replaces it only when the new run first saves.
 function persist(){saveWarning=!writeRegionSave(storage,{progress,position:safePosition});writeParlorTalks(storage,parlorTalks);if(hadOpening)writeOpening(storage,opening?'started':'done');lastSavedAt=Date.now();}
 function inform(text:string){notice=text;if(noticeTimer)clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice='',5000);}
 function openTalk(id:ParlorTalkId){dialogueId=id;dialogue=createDialogueSession(parlorStories[id].graph);modal=null;}
 $effect(()=>{
  const active=dialogueId??openingLine;if(!active)return;
  let cancelled=false;
  void tick().then(()=>{if(!cancelled)document.querySelector<HTMLButtonElement>('button[aria-label="advance dialogue"]')?.focus();});
  return()=>{cancelled=true;};
 });
 function worldReady(){if(!live)return;loading=false;if(waking){clearTimeout(wakeTimer);wakeTimer=setTimeout(()=>waking=false,1600);}if(document.hidden&&!dialogue)modal='paused';if(!readySent){readySent=true;onReady();}}
 function stageReady(){if(live)loading=false;}
 function fail(cause:unknown){if(!live)return;stopClock();round=null;stopParcelClock();parcel=null;telescope=null;volleyball=false;volleyState=null;fishing=false;fishView=null;inspecting=false;closeTownGame();console.error('First region loading failed:',cause);loading=false;error='地圖、角色或音樂未能載入。你的進度已保留，可以重試或返回王城。';if(!readySent){readySent=true;onReady();}}
 function updatePosition(next:RegionPoint,label:string){
  if(mode!=='world'||error)return;position=next;locationLabel=label;
  // Indoors the door stays the safe position, so a save never resumes inside the room.
  if(indoorsAt(next)){if(Date.now()-lastSavedAt>5000)persist();return;}
  const onGround=Math.abs(next.y-regionHeight(next.x,next.z,next.y)-1.2)<.3;
  if(onGround)safePosition={...next};
  const place=nearbyRegionPlace(next,REGION_INTERACTION_PLACES,regionHeight);
  if(place?.kind==='vista'){
   const discovered=discoverRegionSite(progress,place.id);if(discovered!==progress){progress=discovered;inform(`發現 ${place.name} · ${progress.discoveries.length}/${REGION_VISTAS.length} 處風景`);persist();}
  }
  if(Date.now()-lastSavedAt>5000&&onGround)persist();
 }
 /** The introduction ends with an invitation, so it leads straight to the parlor menu. */
 function finishTalk(){const introduced=parlorTalks===0;parlorTalks++;writeParlorTalks(storage,parlorTalks);dialogue=undefined;dialogueId=null;if(introduced)modal='parlor';}
 function talkToGuide(id:OpeningTalkId){openingLine=id;dialogue=createDialogueSession(openingTalk(id,readHero(storage)));modal=null;}
 function finishGuideTalk(){
  const said=openingLine;dialogue=undefined;openingLine=null;
  if(said==='greeting'){lessons=startLessons();opening='lessons';}else endOpening();
 }
 /** The town is the player's from here. */
 function endOpening(){opening=null;persist();inform('自由探索白色王城');}
 function underWay(seconds:number){
  if(opening!=='voyage'||fading)return;
  if(seconds>=VOYAGE_SECONDS)land();else if(voyageLine(seconds)!==voyageLine(voyageSeconds))voyageSeconds=seconds;
 }
 function land(){if(opening==='voyage'&&!fading)passDoor(LANDING,LANDING_FACING,()=>{opening='ashore';persist();});}
 function practise(sample:LessonSample,dt:number){
  if(opening!=='lessons')return;
  const next=stepLessons(lessons,sample,dt);
  if(next.index>lessons.index)world?.playCue(next.index===LESSONS.length?'stage.goal':'stage.checkpoint');
  lessons=next;if(lessonsOver(next))opening='report';
 }
 function interact(){
  if(paused||townGame)return; // a town game reads its own buttons
  if(ride){if(ride.seat)world?.useSeat();return;} // what the train passes over is out of reach
  if(telescope!==null){telescope=null;return;}
  if(round&&letterHere!==undefined){deliver(letterHere);return;}
  if(guideHere){talkToGuide(opening==='report'?'farewell':'greeting');return;}
  if(office){openCounter(office);return;}
  if(gameSpot){townHud=null;townResult=null;townGame=gameSpot;world?.playCue('ui.confirm');return;}
  // Anything that takes the player away from the streets ends the round.
  if(round&&(nearCourt||nearJettyEnd||parlorSpot||nearDoor||nearGallery||(nearby&&isStageId(nearby.id))))returnLetters();
  if(nearCourt){volleyState=null;volleyball=true;return;}
  if(nearJettyEnd){fishView=null;fishNews='';fishCatches=0;fishing=true;return;}
  if(parlorSpot){if(parlorSpot==='exit')leaveParlor();else if(parlorTalks===0)openTalk(parlorTalk(0));else modal='parlor';return;}
  if(nearDoor){enterParlor();return;}
  if(nearGallery){enterGallery();return;}
  if(lobbySpot){if(lobbySpot==='exit')leaveGallery();else modal='gallery';return;}
  if(byStairs){climbBack();return;}
  if(nearTelescope!==undefined){telescope=nearTelescope;return;}
  if(mode!=='world'||!nearby)return;
  if(isOverworldStage(nearby.id)){pendingExpedition=nearby.id;modal='expedition';return;}
  inform(nearby.description);
 }
 /** Each landed fish goes in the log the moment it is shown. */
 function fished(view:FishingView){
  fishView=view;
  if(view.catches===fishCatches||!view.fish)return;
  fishCatches=view.catches;
  const {log,first,record}=logCatch(fishLog,view.fish);fishLog=log;writeFishingLog(storage,log);
  fishNews=first?'第一次釣到！登錄圖鑑':record?'最大紀錄更新！':'';
 }
 /** A town's houses and streets as a letter round sees them, with its own addresses. */
 function townLetters(id:Office['id']):LetterTown|null{
  const town=TOWNS.find(t=>t.id===id);
  return town?{homes:townHomes(town),grid:townWalkGrid(town),addressName:home=>`${town.name} ${home+1} 號`}:null;
 }
 /** Calling at a counter joins its office to the network, then opens its menu, or takes the parcel meant for it. */
 function openCounter(at:Office){
  if(parcel?.to===at.id){handOver();return;}
  const {log,joined}=joinNetwork(mailLog,at.id);
  if(joined){mailLog=log;writeMailLog(storage,log);inform(`${at.name}加入郵政網 · ${log.network.length}/${OFFICES.length} 間郵局`);}
  counter=at;offerSeed=Date.now();modal='post';
 }
 function startRound(){
  modal=null;
  const at=counter,town=at.id==='white-city'?world?.letterTown():townLetters(at.id);
  const avoid=at.id==='white-city'?[POST_OFFICE,PARLOR_ENTRANCE,GALLERY_ENTRANCE]:[at.counter];
  const planned=town?planLetterRound(town,at.counter,lettersForRound(letterLog.rounds),seededRandom(Date.now()),avoid):null;
  if(!planned){inform('今天沒有要送的信。');return;}
  // The clock waits on the route sheet: the round is planned there, then run.
  round=planned;roundOffice=at;roundClock=0;roundStarted=false;
  world?.playCue('ui.confirm');modal='post-plan';
 }
 function depart(){
  if(!round)return;
  modal=null;if(roundStarted)return;
  roundStarted=true;roundStartedAt=world?.playTime()??0;
  roundTicker=setInterval(()=>{roundClock=(world?.playTime()??roundStartedAt)-roundStartedAt;},100);
  inform(`領取 ${round.addresses.length} 封信 · 計時開始`);
 }
 function stopClock(){if(roundTicker)clearInterval(roundTicker);roundTicker=undefined;}
 /** Cancelling a round takes the letters back to the post office; nothing is paid or recorded. */
 function returnLetters(){if(!round)return;stopClock();round=null;if(modal==='post-plan')modal=null;world?.playCue('ui.back');inform('信件已退回郵局');}
 function deliver(index:number){
  if(!round)return;
  const next=deliverLetter(round,index),left=lettersLeft(next);
  round=next;world?.playCue('stage.checkpoint');
  if(left>0){inform(`已投遞 ${next.addresses[index].name} · 還有 ${left} 封`);return;}
  stopClock();
  const result=finishLetterRound(next,Math.round(((world?.playTime()??roundStartedAt)-roundStartedAt)*10)/10),{log,record}=logLetterRound(letterLog,result);
  letterLog=log;writeLetterLog(storage,log);
  // The first round always sets the best time, so it is not called a record.
  letterResult={result,names:next.addresses.map(a=>a.name),record:record&&log.rounds>1};
  round=null;world?.playCue('stage.goal');modal='post-result';
 }
 function closeLetterResult(){letterResult=null;resume();}
 function stopParcelClock(){if(parcelTicker)clearInterval(parcelTicker);parcelTicker=undefined;}
 function takeParcel(next:Parcel){
  modal=null;parcel=next;parcelClock=0;parcelStartedAt=world?.playTime()??0;
  parcelTicker=setInterval(()=>{parcelClock=(world?.playTime()??parcelStartedAt)-parcelStartedAt;},100);
  world?.playCue('ui.confirm');inform(`領取包裹 · 寄往${officeById(next.to).name} · 計時開始`);
 }
 function returnParcel(){if(!parcel)return;stopParcelClock();parcel=null;if(modal==='post')modal=null;world?.playCue('ui.back');inform('包裹已退回郵局');}
 function handOver(){
  if(!parcel)return;
  stopParcelClock();
  const result=deliverParcel(parcel,Math.round(((world?.playTime()??parcelStartedAt)-parcelStartedAt)*10)/10),{log,record}=logParcel(mailLog,result);
  mailLog=log;writeMailLog(storage,log);parcelResult={result,record};parcel=null;
  world?.playCue('stage.goal');modal='parcel-result';
 }
 /** A town game has ended: its score goes in the book. */
 function finishTownGame(result:MinigameResult){
  if(!townGame)return;
  const {log,record}=logMinigame(minigameLog,townGame.id,result.score);minigameLog=log;writeMinigameLog(storage,log);
  townResult={result,record};townAgain.ended();
 }
 /** Play again by key or pad: those are the game's own buttons, so the result stands a moment first. */
 function townAgainByButton(){if(townAgain.open())restartTownGame();}
 function restartTownGame(){townResult=null;world?.restartTownGame();}
 function closeTownGame(){townGame=null;townHud=null;townResult=null;}
 const PARCEL_WORDS={S:'比馬車還快！',A:'跑得真快',B:'平安送達',C:'下次走大路試試'} as const;
 /** A door is a short fade and a teleport within the same world: no scene load. */
 function passDoor(point:RegionPoint,facing:{x:number;z:number},then?:()=>void){
  const ms=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:DOOR_FADE_MS;
  const arrive=()=>{fadeTimer=undefined;if(!live)return;world?.teleport(point,facing);position={...point};then?.();fading=false;};
  fading=true;modal=null;
  if(ms)fadeTimer=setTimeout(arrive,ms);else arrive();
 }
 function enterParlor(){safePosition={...PARLOR_RETURN};persist();passDoor(PARLOR_ARRIVAL,PARLOR_ARRIVAL_FACING);}
 function leaveParlor(){safePosition={...PARLOR_RETURN};persist();passDoor(PARLOR_RETURN,PARLOR_RETURN_FACING);}
 function enterGallery(){safePosition={...GALLERY_RETURN};persist();passDoor(LOBBY_ARRIVAL,LOBBY_FACING);}
 function leaveGallery(){safePosition={...GALLERY_RETURN};persist();passDoor(GALLERY_RETURN,GALLERY_RETURN_FACING);}
 /** Down the stairs to the gallery, where the walk begins in the room as it should be. */
 function beginInspection(){
  if(!world?.galleryReady()){resume();inform('還有藏品正在搬進來，請稍等一下。');return;}
  passDoor(CELLAR_ARRIVAL,CELLAR_FACING,()=>{room=startInspection();answer=null;inspecting=true;});
 }
 /** The world stands still behind a dialog, so the keeper speaks only once the front room has been drawn. */
 function thank(){if(live&&!paused&&mode==='world'&&lobbySpot==='keeper')modal='gallery-done';}
 function climbBack(then?:()=>void){passDoor(LOBBY_FROM_BELOW,LOBBY_FACING,()=>{inspecting=false;answer=null;then?.();});}
 /** A room has been left: the answer goes on the screen, and what was caught in the book. */
 function judged(verdict:Verdict){
  if(!inspecting||fading)return;
  room=verdict.next;
  const {log,first}=logVerdict(inspectionLog,verdict);
  if(log!==inspectionLog){inspectionLog=log;writeInspectionLog(storage,log);}
  if(verdict.outcome==='done'){world?.playCue('stage.goal');climbBack(()=>{thanksTimer=setTimeout(thank,THANKS_MS);});return;}
  if(verdict.outcome==='learnt')return;
  const good=verdict.outcome==='right',what=verdict.was&&CHANGES[verdict.was];
  world?.playCue(good?'stage.checkpoint':'ui.back');
  answer={good,key:(answer?.key??0)+1,text:good?'答對了':'差一點，從頭再來',detail:good?(what?`${what}${first?' · 新發現':''}`:'剛才那間沒有不同'):what?`剛才${what}`:'剛才那間其實沒有不同'};
 }
 function startExpedition(){returnParcel();persist();spawn={...safePosition};modal=null;loading=true;epoch++;mode=pendingExpedition;}
 function stageComplete(id:StageId){if(mode!==id)return;if(isRegionExpedition(id))progress=completeRegionExpedition(progress,id);persist();}
 function returnToWorld(){waking=isDreamStage(mode);loading=true;error='';modal=null;epoch++;mode='world';}
 function retry(){error='';loading=true;epoch++;}
 function resume(){if(!document.hidden){modal=null;}}
 // A round survives a pause (the tab hidden, say): its clock reads play time, which stops with the world.
 function pause(){if(mode==='world'&&!loading&&!dialogue&&!modal){telescope=null;volleyball=false;volleyState=null;fishing=false;fishView=null;closeTownGame();modal='paused';}}
 function closeMap(){modal=mapFromIntroduction?'expedition':null;mapFromIntroduction=false;}
 function openMap(){mapFromIntroduction=false;modal='map';}
 // During a round the map key brings up the route sheet; the full map stays in the pause menu.
 function openSheet(){if(round)modal='post-plan';else openMap();}
 function track(id:RegionPlaceId){tracked=id;closeMap();inform(`追蹤 ${REGION_MAP_PLACES.find(p=>p.id===id)!.name}`);}
 function leave(){persist();onExit?.();}
 function reset(){returnLetters();returnParcel();inspecting=false;world?.reset();position={...REGION_SPAWN};safePosition={...REGION_SPAWN};spawn={...REGION_SPAWN};persist();resume();inform('已返回王城南門');}
 function keydown(event:KeyboardEvent){
  // Nothing but the way past it is open on the boat.
  if(opening==='voyage'&&!modal&&!loading&&!error){if(event.key==='Escape'&&!event.repeat){event.preventDefault();land();}return;}
  if(modal==='expedition'||modal==='parlor'||modal==='mahjong'||modal==='post'||modal==='post-plan'||modal==='post-result'||modal==='parcel-result'||modal==='gallery'||modal==='gallery-done')return;
  if(townGame&&!modal&&!loading&&!error){if(event.key==='Escape'){event.preventDefault();closeTownGame();}else if(event.key==='Enter'&&townResult&&!(event.target instanceof HTMLButtonElement)){event.preventDefault();if(!event.repeat)townAgainByButton();}return;}
  if(event.defaultPrevented||event.repeat||event.altKey||event.ctrlKey||event.metaKey||mode!=='world'||loading||fading||dialogue||error)return;
  if(telescope!==null&&!modal){if(event.key==='Escape'||event.key.toLowerCase()==='e'){event.preventDefault();telescope=null;}return;}
  if(fishing&&!modal){if(event.key==='Escape'){event.preventDefault();fishing=false;}return;}
  if(volleyball&&!modal){if(event.key==='Escape'){event.preventDefault();volleyball=false;}else if(event.key==='Enter'&&volleyState?.phase==='over'&&!(event.target instanceof HTMLButtonElement)){event.preventDefault();if(!event.repeat&&volleyAgain.open())world?.restartVolleyball();}return;}
  if(round&&!modal&&event.key==='Escape'){event.preventDefault();returnLetters();return;}
  if(event.key==='Escape'){event.preventDefault();if(modal==='map')closeMap();else if(modal)resume();else pause();}
  else if(event.key.toLowerCase()==='m'&&(!modal||modal==='map')){event.preventDefault();if(modal)closeMap();else openSheet();}
  else if(event.key.toLowerCase()==='e'&&!modal&&prompt){event.preventDefault();interact();}
 }
 onMount(()=>{const save=()=>persist();window.addEventListener('pagehide',save);return()=>window.removeEventListener('pagehide',save);});
 onDestroy(()=>{live=false;stopClock();stopParcelClock();if(noticeTimer)clearTimeout(noticeTimer);if(fadeTimer)clearTimeout(fadeTimer);clearTimeout(thanksTimer);clearTimeout(wakeTimer);});
</script>
<svelte:window onkeydown={keydown}/>
{#if !error}
 {#key epoch}
  {#if mode==='world'}<RegionWorld bind:this={world} {paused} {opening} onVoyage={underWay} onKnight={practise} dash={!round&&!townGame&&!inspecting} {inspecting} onVerdict={judged} townGame={townGame?.id??null} onTownHud={hud=>townHud=hud} onTownResult={finishTownGame} {telescope} {volleyball} onVolley={state=>{if(state.phase==='over'&&volleyState?.phase!=='over')volleyAgain.ended();volleyState=state;}} {fishing} onFish={fished} letters={pendingDoors} {spawnFacing} targetId={round?null:tracked} {spawn} onReady={worldReady} onFailure={fail} onRide={value=>{if(value?.seat!==ride?.seat||!value!==!ride)ride=value;}} onPosition={updatePosition} onPause={pause} onHeading={value=>heading=value} onPlayerHeading={value=>playerHeading=value}/>
  {:else if stageKind(mode)==='course'}<CourseSession stageId={mode} onReady={stageReady} onFailure={fail} onExit={returnToWorld} onComplete={()=>stageComplete(mode as StageId)} exitLabel="返回白色王城"/>
  {:else}<PalaceSession stageId={mode} onReady={stageReady} onFailure={fail} onExit={returnToWorld} onComplete={()=>stageComplete(mode as StageId)} exitLabel="返回白色王城"/>{/if}
 {/key}
{/if}
<!-- Above stage HUDs (10), below the touch controls (12) so their buttons stay tappable. -->
<UiViewport layer={11}>
{#if mode==='world'&&!loading&&!error}
 <div inert={paused||opening==='voyage'||telescope!==null||volleyball||fishing||!!townGame} hidden={modal==='paused'||opening==='voyage'||volleyball||fishing||(!!townGame&&townGame.id!=='hot-spring-inn')}><RegionHud subdued={!!dialogue||telescope!==null} position={mapPosition} {heading} {playerHeading} {locationLabel} navigationId={tracked} guide={letterGuide??openingGuide} objective={openingObjective} letters={pendingDoors} prompt={paused||telescope!==null||volleyball||fishing||townGame?'':prompt} {notice} {saveWarning} onInteract={interact} onMap={openSheet} onPause={pause}/></div>
{/if}
{#if telescope!==null&&!error}<TelescopeOverlay onClose={()=>telescope=null}/>{/if}
{#if round&&!error&&modal!=='paused'}<LetterRoundOverlay left={lettersLeft(round)} total={round.addresses.length} seconds={roundClock} par={round.par} officeName={roundOffice.name}/>{/if}
{#if parcel&&!error&&modal!=='paused'}<ParcelOverlay to={officeById(parcel.to).name} goods={parcel.goods} seconds={parcelClock} par={parcel.par}/>{/if}
{#if inspecting&&!fading&&!error&&modal!=='paused'}<InspectionOverlay right={room.right} original={room.original} call={answer}/>{/if}
{#if fishing&&!error&&modal!=='paused'}<FishingOverlay view={fishView} log={fishLog} news={fishNews} onClose={()=>fishing=false}/>{/if}
{#if volleyball&&!error&&modal!=='paused'}<VolleyballOverlay state={volleyState} onRestart={()=>world?.restartVolleyball()} onClose={()=>volleyball=false}/>{/if}
{#if opening&&mode==='world'&&!loading&&!dialogue&&!modal&&!error&&telescope===null&&!volleyball&&!fishing&&!townGame}<OpeningOverlay phase={opening} seconds={voyageSeconds} {lessons} onSkip={land}/>{/if}
{#if dialogue&&openingLine}
 {#key openingLine}<DialogueOverlay chapter={openingChapter(openingLine)} session={dialogue} showPortrait={false} playCue={cue=>world?.playCue(cue)} onFinished={finishGuideTalk}/>{/key}
{/if}
{#if dialogue&&dialogueId}
 {#key dialogueId}<DialogueOverlay chapter={parlorStoryChapter(dialogueId)} session={dialogue} showPortrait={dialogue.speaker==='悠太翼'} playCue={cue=>world?.playCue(cue)} onFinished={finishTalk}/>{/key}
{/if}
{#if loading&&readySent}
 <!-- A dream is entered and left through its veil rather than the loading page. -->
 {#if isDreamStage(mode)}<DreamVeil message={dreamMessage(mode)}/>
 {:else if mode==='world'&&waking}<DreamVeil message="從幻境裡醒來…"/>
 {:else}<LoadingPage message={mode==='world'?'正在返回白色王城…':'正在前往'+getStageInfo(mode).title+'…'}/>{/if}
{:else if waking&&mode==='world'&&!error}<DreamVeil direction="out"/>{/if}
{#if modal==='map'}<RegionMap {progress} position={mapPosition} initialPlace={mapFromIntroduction?pendingExpedition:null} onClose={closeMap} onTrack={track}/>{/if}
{#if modal==='paused'&&!error}
 <PauseScreen onResume={resume} resumeLabel="繼續旅途" chapterTitle="白色王城" subtitle={objective.title} location={locationLabel} objective={objective.title} detail={objective.detail} tip="按 M 開啟地圖，選取地點後可追蹤目的地。旅途進度會自動記錄。"
  actions={[...(opening?[{label:'略過開場教學',english:'SKIP OPENING',run:()=>{resume();if(opening==='voyage')passDoor(LANDING,LANDING_FACING,endOpening);else endOpening();}}]:[]),...(inspecting?[{label:'結束巡檢，回到櫃台',english:'BACK TO THE DESK',run:()=>climbBack()}]:[]),{label:'地圖與旅途紀錄',english:'WORLD MAP',run:openMap},{label:'返回王城南門',english:'RETURN TO GATE',run:reset},{label:'返回主選單',english:'MAIN MENU',run:leave}]}/>
{/if}
{#if modal==='expedition'&&!error}
 <ExpeditionIntro host={getActivityHost(pendingExpedition)} expedition={pendingExpedition} completed={readStageBest(pendingExpedition)!==null||regionExpeditionDone(progress,pendingExpedition)} onStart={startExpedition} onClose={resume} onMap={()=>{tracked=pendingExpedition;mapFromIntroduction=true;modal='map';}}/>
{/if}
{#if modal==='parlor'&&!error}
 <InformationDialog title="一目元" ariaLabel="白石台麻館" body="要坐下來打一圈，還是聊聊天？" onClose={resume} actions={[
  {label:'打麻將',english:'PLAY MAHJONG',run:()=>modal='mahjong',primary:true},
  {label:'聊天',english:'TALK',run:()=>openTalk(parlorTalk(parlorTalks))},
  {label:'先不要',english:'BACK',run:resume}
 ]}/>
{/if}
{#if modal==='gallery'&&!error}
 <InformationDialog title="館員" ariaLabel={GALLERY_NAME} body={`歡迎光臨${GALLERY_NAME}。可以請你幫忙巡檢地下的藏品廊嗎？第一間是原本的樣子，請先記住。之後每一間，跟原本一樣就往前走，有哪裡不同就往回走。連續答對 ${ROOMS_TO_PASS} 間就完成了；答錯會從頭開始。${inspectionLog.finished||inspectionLog.caught.length?`\n已完成 ${inspectionLog.finished} 次巡檢 · 找到過 ${inspectionLog.caught.length}/${CHANGE_IDS.length} 種不同`:''}`} onClose={resume} actions={[
  {label:'開始巡檢',english:'START INSPECTION',run:beginInspection,primary:true},
  {label:'先不要',english:'BACK',run:resume}
 ]}/>
{/if}
{#if modal==='gallery-done'&&!error}
 <InformationDialog title="巡檢完成" ariaLabel="巡檢完成" body={`連續 ${ROOMS_TO_PASS} 間都看對了，謝謝你！\n完成 ${inspectionLog.finished} 次巡檢 · 找到過 ${inspectionLog.caught.length}/${CHANGE_IDS.length} 種不同${inspectionLog.caught.length===CHANGE_IDS.length?'，每一種都找到了！':''}`} onClose={resume} actions={[
  {label:'再巡一次',english:'AGAIN',run:beginInspection},
  {label:'好',english:'OK',run:resume,primary:true}
 ]}/>
{/if}
{#if modal==='post'&&!error}
 <InformationDialog title={counter.name} ariaLabel={`${counter.name}櫃台`} body={postOffer} onClose={resume} actions={parcel?[
  {label:'退回包裹',english:'RETURN PARCEL',run:returnParcel},
  {label:'繼續送',english:'BACK',run:resume,primary:true}
 ]:[
  {label:'開始送信',english:'START ROUND',run:startRound,primary:true},
  ...parcelOffers.map(p=>({label:`包裹 → ${officeById(p.to).town}`,english:`${p.metres} M · PAR ${formatLetterTime(p.par)}`,run:()=>takeParcel(p)})),
  {label:'先不要',english:'BACK',run:resume}
 ]}/>
{/if}
{#if modal==='post-plan'&&round&&!error}<LetterPlanSheet {round} office={roundOffice.counter} officeName={roundOffice.name} position={mapPosition} started={roundStarted} seconds={roundClock} onDepart={depart} onReturn={returnLetters} onClose={resume}/>{/if}
{#if modal==='post-result'&&letterResult&&!error}<LetterResultCard result={letterResult.result} names={letterResult.names} record={letterResult.record} total={letterLog.pay} officeName={roundOffice.name} onClose={closeLetterResult}/>{/if}
{#if modal==='parcel-result'&&parcelResult&&!error}
 <InformationDialog title={`包裹送達 · 評價 ${parcelResult.result.grade}`} ariaLabel="包裹送達" body={`${PARCEL_WORDS[parcelResult.result.grade]}　${officeById(parcelResult.result.parcel.from).town} → ${officeById(parcelResult.result.parcel.to).town}，${parcelResult.result.parcel.metres} m。用時 ${formatLetterTime(parcelResult.result.seconds)}，標準 ${formatLetterTime(parcelResult.result.parcel.par)}。郵資 +${parcelResult.result.pay}（包裹累計 ${mailLog.pay}）。${parcelResult.record?'　這條路線的最佳紀錄！':''}`} onClose={()=>{parcelResult=null;resume();}} actions={[
  {label:'好',english:'OK',run:()=>{parcelResult=null;resume();},primary:true}
 ]}/>
{/if}
{#if townGame&&!error&&modal!=='paused'}<TownGameOverlay spot={townGame} hud={townHud} result={townResult} best={minigameLog.best[townGame.id]} onRestart={restartTownGame} onAgain={townAgainByButton} onClose={closeTownGame}/>{/if}
{#if modal==='mahjong'&&!error}<MahjongTable onClose={resume} playCue={cue=>world?.playCue(cue)}/>{/if}
{#if error}
 <InformationDialog title="暫時無法抵達" body={error} actions={[
  {label:'重新載入',english:'RETRY',run:retry,primary:true},
  ...(mode!=='world'?[{label:'返回王城',english:'RETURN',run:returnToWorld}]:[]),
  {label:'返回主選單',english:'MAIN MENU',run:leave}
 ]}/>
{/if}
<div class="door-fade" class:shown={fading} aria-hidden="true"></div>
</UiViewport>
<style>
 .door-fade{position:fixed;inset:0;background:#f3f6fa;opacity:0;pointer-events:none;transition:opacity 280ms ease}
 .door-fade.shown{opacity:1}
 @media (prefers-reduced-motion:reduce){.door-fade{transition:none}}
</style>
