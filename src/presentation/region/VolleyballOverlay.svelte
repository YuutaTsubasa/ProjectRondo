<script lang="ts">
 import type {VolleyState} from './beachVolleyball';
 import {inputStatus} from '../input/deviceInput';
 let {state,onRestart,onClose}:{state:VolleyState|null;onRestart:()=>void;onClose:()=>void}=$props();
 // The pad's face buttons by family: jump, hit, leave.
 const pad=$derived($inputStatus.family==='playstation'?{jump:'✕',hit:'□／○',leave:'OPTIONS'}:{jump:'A',hit:'X／B',leave:'START'});
 const message=$derived(!state?'':state.phase==='over'?(state.winner===0?'你贏了！':'對手獲勝'):state.phase==='ready'?(state.server===0?'你發球':'對手發球'):state.phase==='point'?'得分！':'');
</script>
<div class="volley" role="region" aria-label="沙灘排球">
 {#if state}
  <div class="board" aria-live="polite">
   <span class="side you">你</span><b>{state.score[0]}</b><span class="dash">—</span><b>{state.score[1]}</b><span class="side them">對手</span>
   <small>{state.target} 分勝</small>
  </div>
  {#if message}<p class="call" class:over={state.phase==='over'}>{message}</p>{/if}
  {#if state.phase==='over'}<div class="end"><button onclick={onRestart}>再來一場</button><button onclick={onClose}>離開球場</button></div>{#if $inputStatus.device==='gamepad'}<p class="again">按 {pad.jump} 再來一場</p>{/if}{/if}
 {/if}
 {#if $inputStatus.device==='gamepad'}
  <p class="help">左搖桿 移動　{pad.jump} 跳　{pad.hit} 擊球（空中＝扣殺，移動中＝飛撲）<br>扣殺時 推前 重扣、拉後 高吊、左右 斜線　{pad.leave} 離開</p>
 {:else if $inputStatus.device==='touch'}
  <p class="help touch">擊球：空中＝扣殺，移動中＝飛撲　扣殺時推搖桿決定方向</p>
 {:else}
  <p class="help">WASD／方向鍵 移動　空白鍵 跳　J 擊球（空中＝扣殺，移動中＝飛撲）<br>扣殺時 W 重扣、S 高吊、A／D 斜線　Esc 離開</p>
 {/if}
</div>
<style>
 .volley{position:fixed;inset:0;pointer-events:none;color:#fffdf4;font-family:var(--font-body);text-shadow:0 2px 6px #06204a99}
 .board{position:absolute;top:28px;left:50%;transform:translateX(-50%);display:flex;align-items:baseline;gap:16px;padding:10px 26px;background:linear-gradient(#1d5fb0e6,#123f7de6);border:2px solid #ffe066;border-radius:4px;box-shadow:0 6px 18px #08214066}
 .board b{font:800 44px var(--font-body);min-width:1.2em;text-align:center}
 .side{font-size:17px;letter-spacing:3px}.you{color:#9fd0ff}.them{color:#8ff0d8}
 .dash{opacity:.7}
 small{position:absolute;left:50%;bottom:-24px;transform:translateX(-50%);font-size:13px;letter-spacing:2px;white-space:nowrap;color:#fff6c9}
 .call{position:absolute;top:30%;left:0;right:0;margin:0;text-align:center;font:800 54px var(--font-body);letter-spacing:8px;color:#ffe066;animation:pop .35s ease-out both}
 .call.over{top:26%;font-size:64px}
 .end{position:absolute;top:46%;left:50%;transform:translateX(-50%);display:flex;gap:18px;pointer-events:auto}
 .end button{padding:12px 26px;border:2px solid #ffe066;background:#1d5fb0e6;color:inherit;font:700 20px var(--font-body);letter-spacing:3px;cursor:pointer}
 .end button:hover,.end button:focus-visible{background:#2f7fe0;outline:none}
 .help{position:absolute;left:max(40px,3cqw);bottom:40px;margin:0;font-size:15px;line-height:1.8;letter-spacing:1px;color:#f4f8ff;background:#0b1f3a80;padding:8px 14px;border-radius:3px}
 .again{position:absolute;top:calc(46% + 64px);left:0;right:0;margin:0;text-align:center;font-size:16px;letter-spacing:2px}
 .help.touch{bottom:auto;top:max(16px,env(safe-area-inset-top));left:max(16px,env(safe-area-inset-left));font-size:12px;line-height:1.5}
 @keyframes pop{from{opacity:0;transform:scale(1.4)}to{opacity:1;transform:none}}
 @media(prefers-reduced-motion:reduce){.call{animation:none}}
</style>
