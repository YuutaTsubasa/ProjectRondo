<script lang="ts">
 import {onDestroy} from 'svelte';
 import type {MinigameId,MinigameResult,MinigameSpot} from '../../domain/minigames/minigame';
 import type {TownGameHud} from './townGames/townGame';
 import {deviceInput,inputStatus} from '../input/deviceInput';
 import './gameHud.css';
 /**
  * The score panel over a town game played in the world, in the games' shared look (gameHud.css): the game's
  * name, its score and state, a short call in the middle, how to play, and the result when it ends.
  */
 let {spot,hud,result,best,onRestart,onClose}:{spot:MinigameSpot;hud:TownGameHud|null;result:{result:MinigameResult;record:boolean}|null;best:number|undefined;onRestart:()=>void;onClose:()=>void}=$props();
 const pad=$derived($inputStatus.family==='playstation'?{alt:'✕',act:'□／○',leave:'OPTIONS'}:{alt:'A',act:'X／B',leave:'START'});
 /** How to play, for keyboard, pad and touch. The inn is played on foot, with the knight's own controls. */
 const HELP:Record<MinigameId,{keys:string;pad:(p:typeof pad)=>string;touch:string}>={
  'fairy-tennis':{keys:'WASD／方向鍵 移動　J／Enter 揮劍擊球（球進到身邊時）　推 W／S 打深／打短，A／D 斜線',pad:p=>`左搖桿 移動　${p.act} 揮劍擊球　擊球時推搖桿控制方向`,touch:'揮劍：球到身邊時按，推搖桿控制方向'},
  'hot-spring-inn':{keys:'WASD 走路　在門口按 E／J 帶客人，到空浴池按 E 讓客人入浴，到爐灶按 E 加柴（地上的金圈是按鍵會做的事）',pad:p=>`走到門口、浴池、爐灶按 ${p.act}`,touch:'走到門口、浴池、爐灶按「互動」'},
  'snowball-fight':{keys:'A／D 瞄準　J／Enter 丟雪球　按住 空白鍵／K 蹲下躲雪球',pad:p=>`左搖桿 瞄準　${p.act} 丟雪球　按住 ${p.alt} 蹲下`,touch:'推搖桿瞄準，按住「蹲下」躲雪球'},
  'desert-bike':{keys:'A／D 左右閃避（彎道內側比較近）　按住 空白鍵／K 煞車　油門自動',pad:p=>`左搖桿 左右閃避　按住 ${p.alt} 煞車`,touch:'推搖桿左右閃避，按住「煞車」減速'},
 };
 const help=$derived($inputStatus.device==='gamepad'?HELP[spot.id].pad(pad)+`　${pad.leave} 離開`:$inputStatus.device==='touch'?HELP[spot.id].touch:HELP[spot.id].keys+'　Esc 離開');
 // On a pad, A plays again once the game is over.
 const stop=deviceInput.onAction(action=>{if(result&&action==='jump')onRestart();});
 onDestroy(stop);
</script>
<div class="town-game gh-root" role="region" aria-label={spot.name}>
 <div class="board gh-plate" aria-live="polite">
  <span class="gh-tag"><small>{spot.english}</small><span>{spot.name}</span></span>
  {#if hud}<b class="gh-number">{hud.score}</b><span class="gh-label">{hud.status}</span>{/if}
 </div>
 {#if hud?.call&&!result}{#key hud.call}<p class="call gh-call">{hud.call}</p>{/key}{/if}
 {#if result}
  <div class="end gh-plate gh-card">
   <p class="gh-eyebrow">RESULT · {spot.english}</p>
   <h2 class="gh-title">{spot.name}</h2>
   <p class="gh-grade" aria-label={`評價 ${result.result.grade}`}><span></span><b>{result.result.grade}</b></p>
   <p class="gh-body">{result.result.line}</p>
   <div class="gh-rule" aria-hidden="true"><span></span><i></i><span></span></div>
   <p class="gh-body">得分 {result.result.score}{#if result.record}　<em>最佳紀錄！</em>{:else if best!==undefined}　最佳 {Math.max(best,result.result.score)}{/if}</p>
   <div class="gh-actions"><button class="gh-action primary" onclick={onRestart}><span>再玩一次</span></button><button class="gh-action" onclick={onClose}><span>離開</span></button></div>
   {#if $inputStatus.device==='gamepad'}<p class="gh-label">按 {pad.alt} 再玩一次</p>{/if}
  </div>
 {/if}
 <p class="gh-help" class:touch={$inputStatus.device==='touch'}>{help}</p>
</div>
<style>
 .town-game{z-index:8}
 .board{position:absolute;top:24px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:18px;padding:0 26px 0 0;min-height:52px;white-space:nowrap}
 .call{top:28%}
 .end{position:absolute;top:16%;left:50%;transform:translateX(-50%);min-width:min(440px,calc(86vw / var(--gh-scale,1)))}
</style>
