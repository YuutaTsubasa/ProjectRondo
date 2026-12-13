<script lang="ts">
 import type {VolleyState} from './beachVolleyball';
 import {inputStatus} from '../input/deviceInput';
 import './gameHud.css';
 let {state,onRestart,onClose}:{state:VolleyState|null;onRestart:()=>void;onClose:()=>void}=$props();
 // The pad's face buttons by family: jump, hit, leave.
 const pad=$derived($inputStatus.family==='playstation'?{jump:'✕',hit:'□／○',leave:'OPTIONS'}:{jump:'A',hit:'X／B',leave:'START'});
 const message=$derived(!state?'':state.phase==='over'?(state.winner===0?'你贏了！':'對手獲勝'):state.phase==='ready'?(state.server===0?'你發球':'對手發球'):state.phase==='point'?'得分！':'');
</script>
<div class="volley gh-root" role="region" aria-label="沙灘排球">
 {#if state}
  <div class="board gh-plate" aria-live="polite">
   <span class="gh-tag"><small>BEACH VOLLEYBALL</small><span>沙灘排球</span></span>
   <span class="gh-label">你</span><b class="gh-number">{state.score[0]}</b><span class="dash" aria-hidden="true"></span><b class="gh-number">{state.score[1]}</b><span class="gh-label">對手</span>
   <span class="target gh-label">{state.target} 分勝</span>
  </div>
  {#if message}{#key message}<p class="call gh-call" class:over={state.phase==='over'}>{message}</p>{/key}{/if}
  {#if state.phase==='over'}<div class="end gh-actions"><button class="gh-action primary" onclick={onRestart}><span>再來一場</span></button><button class="gh-action" onclick={onClose}><span>離開球場</span></button></div>{#if $inputStatus.device==='gamepad'}<p class="again gh-call">按 {pad.jump} 再來一場</p>{/if}{/if}
 {/if}
 {#if $inputStatus.device==='gamepad'}
  <p class="gh-help">左搖桿 移動　{pad.jump} 跳　{pad.hit} 擊球（空中＝扣殺，移動中＝飛撲）<br>扣殺時 推前 重扣、拉後 高吊、左右 斜線　{pad.leave} 離開</p>
 {:else if $inputStatus.device==='touch'}
  <p class="gh-help touch">擊球：空中＝扣殺，移動中＝飛撲　扣殺時推搖桿決定方向</p>
 {:else}
  <p class="gh-help">WASD／方向鍵 移動　空白鍵 跳　J 擊球（空中＝扣殺，移動中＝飛撲）<br>扣殺時 W 重扣、S 高吊、A／D 斜線　Esc 離開</p>
 {/if}
</div>
<style>
 .board{position:absolute;top:24px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:0 24px 0 0;min-height:52px;white-space:nowrap}
 .board b{min-width:1.1em;text-align:center}
 .dash{width:14px;height:2px;background:#7d9fe0}
 .target{padding-left:14px;border-left:1px solid #99baff99}
 .call{top:30%}
 .call.over{top:26%;font-size:46px}
 .end{position:absolute;top:46%;left:0;right:0;margin:0;pointer-events:auto;scale:var(--gh-scale,1);transform-origin:center top}
 .again{top:calc(46% + 72px);font-size:16px;letter-spacing:.2em;animation:none}
 .again:before,.again:after{display:none}
</style>
