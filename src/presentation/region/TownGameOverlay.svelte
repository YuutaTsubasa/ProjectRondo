<script lang="ts">
 import {onDestroy} from 'svelte';
 import type {MinigameId,MinigameResult,MinigameSpot} from '../../domain/minigames/minigame';
 import type {TownGameHud} from './townGames/townGame';
 import {deviceInput,inputStatus} from '../input/deviceInput';
 /**
  * The score panel over a town game played in the world, as volleyball's: the game's name, its score and state,
  * a short call in the middle, how to play, and the result when it ends.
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
<div class="town-game" role="region" aria-label={spot.name}>
 <div class="board" aria-live="polite">
  <span class="name"><small>{spot.english}</small>{spot.name}</span>
  {#if hud}<b>{hud.score}</b><span class="status">{hud.status}</span>{/if}
 </div>
 {#if hud?.call&&!result}{#key hud.call}<p class="call">{hud.call}</p>{/key}{/if}
 {#if result}
  <div class="end">
   <p class="grade"><small>評價</small><b>{result.result.grade}</b></p>
   <p class="line">{result.result.line}</p>
   <p class="points">得分 {result.result.score}{#if result.record}　<em>最佳紀錄！</em>{:else if best!==undefined}　<small>最佳 {Math.max(best,result.result.score)}</small>{/if}</p>
   <div class="actions"><button onclick={onRestart}>再玩一次</button><button onclick={onClose}>離開</button></div>
   {#if $inputStatus.device==='gamepad'}<p class="again">按 {pad.alt} 再玩一次</p>{/if}
  </div>
 {/if}
 <p class="help" class:touch={$inputStatus.device==='touch'}>{help}</p>
</div>
<style>
 .town-game{position:fixed;inset:0;pointer-events:none;color:#fffdf4;font-family:var(--font-body);text-shadow:0 2px 6px #06204a99;z-index:8}
 .board{position:absolute;top:24px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:18px;padding:8px 24px;background:linear-gradient(#1d5fb0e6,#123f7de6);border:2px solid #ffe066;border-radius:4px;box-shadow:0 6px 18px #08214066;white-space:nowrap}
 .name{display:flex;flex-direction:column;font:700 18px var(--font-body);letter-spacing:3px}.name small{font-size:10px;letter-spacing:3px;color:#f8e3a4}
 .board b{font:800 34px var(--font-body);font-variant-numeric:tabular-nums;color:#ffe48a}
 .status{font-size:15px;letter-spacing:1px;color:#d7e3f3}
 .call{position:absolute;top:28%;left:0;right:0;margin:0;text-align:center;font:800 50px var(--font-body);letter-spacing:8px;color:#ffe066;animation:pop .35s ease-out both}
 .end{position:absolute;top:22%;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;padding:22px 40px;background:#06142bcc;border:2px solid #ffe066;pointer-events:auto}
 .grade{margin:0;display:flex;align-items:baseline;gap:12px}.grade small{font-size:16px;letter-spacing:2px}.grade b{font-size:72px;line-height:1;color:#ffe48a}
 .line{margin:0;font-size:18px}.points{margin:0;font-size:16px}.points em{color:#ffe48a;font-style:normal;font-weight:800}
 .actions{display:flex;gap:14px;margin-top:8px}
 .actions button{padding:10px 24px;border:2px solid #ffe066;background:#1d5fb0e6;color:inherit;font:700 18px var(--font-body);letter-spacing:3px;cursor:pointer}
 .actions button:hover,.actions button:focus-visible{background:#2f7fe0;outline:none}
 .again{margin:0;font-size:14px;letter-spacing:2px}
 .help{position:absolute;left:max(40px,3cqw);bottom:40px;margin:0;max-width:70vw;font-size:15px;line-height:1.8;letter-spacing:1px;color:#f4f8ff;background:#0b1f3a80;padding:8px 14px;border-radius:3px}
 .help.touch{bottom:auto;top:max(96px,env(safe-area-inset-top));left:max(16px,env(safe-area-inset-left));font-size:12px;line-height:1.5}
 @keyframes pop{from{transform:scale(1.4);opacity:0}to{transform:scale(1);opacity:1}}
</style>
