<script lang="ts">
 import {onDestroy} from 'svelte';
 import type {MinigameId,MinigameResult,MinigameSpot} from '../../domain/minigames/minigame';
 import type {TownGameHud} from './townGames/townGame';
 import {deviceInput,inputStatus} from '../input/deviceInput';
 import Controls from './Controls.svelte';
 import type {Control} from './controls';
 import './gameHud.css';
 /**
  * The score panel over a town game played in the world, in the games' shared look (gameHud.css): the game's
  * name, its score and state, a short call in the middle, how to play, and the result when it ends.
  */
 let {spot,hud,result,best,onRestart,onClose}:{spot:MinigameSpot;hud:TownGameHud|null;result:{result:MinigameResult;record:boolean}|null;best:number|undefined;onRestart:()=>void;onClose:()=>void}=$props();
 const pad=$derived($inputStatus.family==='playstation'?{alt:'✕',act:['□','○'],leave:'OPTIONS'}:{alt:'A',act:['X','B'],leave:'START'});
 type Pad=typeof pad;
 /** How to play, for keyboard, pad and touch. The inn is played on foot, with the knight's own controls. */
 const HELP:Record<MinigameId,{keys:Control[];pad:(p:Pad)=>Control[];touch:Control[]}>={
  'fairy-tennis':{
   keys:[{keys:['WASD'],does:'移動'},{keys:['J','Enter'],does:'揮劍擊球'},{keys:['W','S'],does:'打深／打短'},{keys:['A','D'],does:'斜線'}],
   pad:p=>[{keys:['左搖桿'],does:'移動'},{keys:p.act,does:'揮劍擊球'},{keys:['左搖桿'],does:'擊球時控制方向'}],
   touch:[{keys:['揮劍'],does:'球到身邊時按'},{keys:['搖桿'],does:'控制方向'}],
  },
  'hot-spring-inn':{
   keys:[{keys:['WASD'],does:'走路'},{keys:['E','J'],does:'帶客人／入浴／加柴'}],
   pad:p=>[{keys:['左搖桿'],does:'走路'},{keys:p.act,does:'帶客人／入浴／加柴'}],
   touch:[{keys:['互動'],does:'在門口、浴池、爐灶按'}],
  },
  'snowball-fight':{
   keys:[{keys:['A','D'],does:'瞄準'},{keys:['J','Enter'],does:'丟雪球'},{keys:['Space','K'],does:'蹲下躲雪球',hold:true}],
   pad:p=>[{keys:['左搖桿'],does:'瞄準'},{keys:p.act,does:'丟雪球'},{keys:[p.alt],does:'蹲下',hold:true}],
   touch:[{keys:['搖桿'],does:'瞄準'},{keys:['蹲下'],does:'躲雪球',hold:true}],
  },
  'desert-bike':{
   keys:[{keys:['A','D'],does:'左右閃避'},{keys:['Space','K'],does:'煞車',hold:true}],
   pad:p=>[{keys:['左搖桿'],does:'左右閃避'},{keys:[p.alt],does:'煞車',hold:true}],
   touch:[{keys:['搖桿'],does:'左右閃避'},{keys:['煞車'],does:'減速',hold:true}],
  },
 };
 /** One line under the controls, for what a key cannot say. */
 const NOTE:Partial<Record<MinigameId,string>>={'hot-spring-inn':'地上的金圈是按鍵會做的事','desert-bike':'油門自動，彎道內側比較近','fairy-tennis':'球進到身邊時再揮'};
 const help=$derived($inputStatus.device==='gamepad'?[...HELP[spot.id].pad(pad),{keys:[pad.leave],does:'離開'}]:$inputStatus.device==='touch'?HELP[spot.id].touch:[...HELP[spot.id].keys,{keys:['Esc'],does:'離開'}]);
 // On a pad, A plays again once the game is over.
 const stop=deviceInput.onAction(action=>{if(result&&action==='jump')onRestart();});
 onDestroy(stop);
</script>
<div class="town-game gh-root" role="region" aria-label={spot.name}>
 <div class="board gh-plate" aria-live="polite">
  <span class="gh-tag"><small>{spot.english}</small><span>{spot.name}</span></span>
  {#if hud}{#key hud.score}<b class="gh-number gh-bump">{hud.score}</b>{/key}<span class="gh-label">{hud.status}</span>{/if}
 </div>
 {#if hud?.call&&!result}{#key hud.call}<p class="call gh-call">{hud.call}</p>{/key}{/if}
 {#if result}
  <div class="end gh-plate gh-card">
   <p class="gh-eyebrow">RESULT</p>
   <h2 class="gh-title">{spot.name}</h2>
   <p class="gh-grade" aria-label={`評價 ${result.result.grade}`}><span></span><b>{result.result.grade}</b></p>
   <p class="gh-body">{result.result.line}</p>
   <div class="gh-rule" aria-hidden="true"><span></span><i></i><span></span></div>
   <p class="gh-score"><span class="gh-label">得分</span><b class="gh-number">{result.result.score}</b>{#if result.record}<em class="gh-record">最佳紀錄！</em>{:else if best!==undefined}<span class="gh-label">最佳 {Math.max(best,result.result.score)}</span>{/if}</p>
   <div class="gh-actions"><button class="gh-action primary" onclick={onRestart}><span>{#if $inputStatus.device==='gamepad'}<kbd class="gh-key round">{pad.alt}</kbd>{/if}再玩一次</span></button><button class="gh-action" onclick={onClose}><span>離開</span></button></div>
  </div>
 {/if}
 <p class="gh-help" class:touch={$inputStatus.device==='touch'}><Controls controls={help}/>{#if NOTE[spot.id]&&$inputStatus.device!=='touch'}<small class="gh-note">{NOTE[spot.id]}</small>{/if}</p>
</div>
<style>
 .town-game{z-index:8}
 .board{position:absolute;top:24px;left:50%;translate:-50% 0;display:flex;align-items:center;gap:18px;padding:0 26px 0 0;min-height:52px;white-space:nowrap}
 .call{top:28%}
 .end{position:absolute;top:16%;left:50%;translate:-50% 0;min-width:min(440px,calc(86cqw / var(--gh-scale,1)))}
</style>
