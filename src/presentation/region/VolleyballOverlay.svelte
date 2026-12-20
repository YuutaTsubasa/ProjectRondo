<script lang="ts">
 import type {VolleyState} from './beachVolleyball';
 import {inputStatus} from '../input/deviceInput';
 import Controls from './Controls.svelte';
 import type {Control} from './controls';
 import './gameHud.css';
 let {state,onRestart,onClose}:{state:VolleyState|null;onRestart:()=>void;onClose:()=>void}=$props();
 // The pad's face buttons by family: jump, hit, leave.
 const pad=$derived($inputStatus.family==='playstation'?{jump:'✕',hit:['□','○'],leave:'OPTIONS'}:{jump:'A',hit:['X','B'],leave:'START'});
 const message=$derived(!state?'':state.phase==='over'?(state.winner===0?'你贏了！':'對手獲勝'):state.phase==='ready'?(state.server===0?'你發球':'對手發球'):state.phase==='point'?'得分！':'');
 const help=$derived<Control[]>($inputStatus.device==='gamepad'?[{keys:['左搖桿'],does:'移動'},{keys:[pad.jump],does:'跳'},{keys:pad.hit,does:'擊球'},{keys:[pad.leave],does:'離開'}]
  :$inputStatus.device==='touch'?[{keys:['擊球'],does:'空中＝扣殺，移動中＝飛撲'},{keys:['搖桿'],does:'扣殺方向'}]
  :[{keys:['WASD'],does:'移動'},{keys:['Space'],does:'跳'},{keys:['J'],does:'擊球'},{keys:['Esc'],does:'離開'}]);
 const note=$derived($inputStatus.device==='touch'?'':$inputStatus.device==='gamepad'?'空中擊球＝扣殺，移動中＝飛撲；扣殺時推前重扣、拉後高吊、左右斜線':'空中擊球＝扣殺，移動中＝飛撲；扣殺時 W 重扣、S 高吊、A／D 斜線');
</script>
<div class="volley gh-root" role="region" aria-label="沙灘排球">
 {#if state}
  <div class="board gh-plate" aria-live="polite">
   <span class="gh-tag"><small>BEACH VOLLEYBALL</small><span>沙灘排球</span></span>
   <span class="gh-label">你</span>{#key state.score[0]}<b class="gh-number gh-bump">{state.score[0]}</b>{/key}<span class="dash" aria-hidden="true"></span>{#key state.score[1]}<b class="gh-number gh-bump">{state.score[1]}</b>{/key}<span class="gh-label">對手</span>
   <span class="target gh-label">{state.target} 分勝</span>
  </div>
  {#if message}{#key message}<p class="call gh-call" class:over={state.phase==='over'}>{message}</p>{/key}{/if}
  {#if state.phase==='over'}<div class="end gh-actions"><button class="gh-action primary" onclick={onRestart}><span>{#if $inputStatus.device==='gamepad'}<kbd class="gh-key round">{pad.jump}</kbd>{/if}再來一場</span></button><button class="gh-action" onclick={onClose}><span>離開球場</span></button></div>{/if}
 {/if}
 <p class="gh-help" class:touch={$inputStatus.device==='touch'}><Controls controls={help}/>{#if note}<small class="gh-note">{note}</small>{/if}</p>
</div>
<style>
 .board{position:absolute;top:24px;left:50%;translate:-50% 0;display:flex;align-items:center;gap:14px;padding:0 24px 0 0;min-height:52px;white-space:nowrap}
 .board b{min-width:1.1em;text-align:center}
 .dash{width:14px;height:2px;background:#7d9fe0}
 .target{padding-left:14px;border-left:1px solid #99baff99}
 .call{top:30%}
 .call.over{top:26%;font-size:46px}
 .end{position:absolute;top:46%;left:0;right:0;margin:0;pointer-events:auto;scale:var(--gh-scale,1);transform-origin:center top}
</style>
