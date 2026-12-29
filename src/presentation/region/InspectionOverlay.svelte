<script lang="ts">
 import './gameHud.css';
 import {ROOMS_TO_PASS} from '../../domain/minigames/inspection';
 /** The inspection under 白石藏品館: how many rooms in a row are right, and what the last answer was. */
 let {right,original,call}:{right:number;original:boolean;/** The last room's answer; `key` changes with each. */call:{text:string;detail:string;good:boolean;key:number}|null}=$props();
</script>
<div class="gh-root">
 <section class="inspection gh-plate gh-tracker" aria-label="藏品廊巡檢">
  <header class="gh-tag"><small>INSPECTION</small><span>藏品廊巡檢</span></header>
  <div class="gh-tracker-body">
   <p class="room">{original?'原本的樣子':`第 ${right+1} 間`}</p>
   <p class="pips" role="img" aria-label={`已答對 ${right} 間，共 ${ROOMS_TO_PASS} 間`}>{#each {length:ROOMS_TO_PASS} as _,i}<i class:done={i<right}></i>{/each}</p>
   <p class="gh-label gh-tracker-hint">{original?'先記住每件藏品，再往前走':'有不同就往回走，沒有就往前走'}</p>
  </div>
 </section>
 {#if call}{#key call.key}
  <div class="answer" class:miss={!call.good} role="status"><strong>{call.text}</strong>{#if call.detail}<span>{call.detail}</span>{/if}</div>
 {/key}{/if}
</div>
<style>
 .room{margin:0;font:700 22px/1.4 'Rondo Chapter Serif','Noto Serif TC',serif;letter-spacing:.08em;color:#122552}
 .pips{display:flex;gap:9px;margin:4px 0 6px;padding-left:3px}
 .pips i{width:11px;height:11px;box-sizing:border-box;transform:rotate(45deg);border:2px solid #7d93bd;background:#ffffffa8;transition:background .3s,border-color .3s}
 .pips i.done{border-color:#326bff;background:#326bff;box-shadow:0 0 7px #4c90ff99}
 .answer{position:absolute;left:50%;top:17%;translate:-50% 0;scale:var(--gh-scale,1);display:flex;flex-direction:column;align-items:center;gap:3px;min-width:250px;padding:10px 46px 12px;text-align:center;color:white;background:linear-gradient(90deg,transparent,#10306bd9 18%,#10306bd9 82%,transparent);animation:answer 4.2s ease both}
 .answer strong{font:700 24px/1.4 'Rondo Chapter Serif','Noto Serif TC',serif;letter-spacing:.1em}
 .answer span{font:500 14px/1.6 var(--font-body);letter-spacing:.06em;color:#dfe9ff}
 .answer.miss{background:linear-gradient(90deg,transparent,#3a4763e0 18%,#3a4763e0 82%,transparent)}
 @keyframes answer{0%{opacity:0;translate:-50% 8px}7%{opacity:1;translate:-50% 0}86%{opacity:1}100%{opacity:0}}
 @media (prefers-reduced-motion:reduce){.answer{animation-name:answer-still}@keyframes answer-still{0%,86%{opacity:1}100%{opacity:0}}}
</style>
