<script lang="ts">
 import type {FishingView} from './coveFishing';
 import {FISH,type FishingLog} from '../../domain/fishing/fishing';
 import {inputStatus} from '../input/deviceInput';
 import Controls from './Controls.svelte';
 import './gameHud.css';
 let {view,log,news,onClose}:{view:FishingView|null;log:FishingLog;news:string;onClose:()=>void}=$props();
 const button=$derived($inputStatus.device==='gamepad'?($inputStatus.family==='playstation'?'✕':'A'):$inputStatus.device==='touch'?'釣竿鈕':'空白鍵');
 const leave=$derived($inputStatus.device==='gamepad'?($inputStatus.family==='playstation'?'OPTIONS':'START'):'Esc');
 const hint=$derived(!view?'':view.phase==='ready'?`按住 ${button} 蓄力，放開拋竿`:view.phase==='charging'?'放開拋竿！':view.phase==='casting'?'':view.phase==='waiting'?'等浮標沉下去……':view.phase==='bite'?`上鉤了！按 ${button}`:view.phase==='reeling'?(view.running?'魚在掙扎！先放開，別讓線斷了':`按住 ${button} 收線，線太緊就放開`):'');
 const call=$derived(!view?'':view.phase==='bite'?'！':view.phase==='escaped'?'魚跑掉了……':view.phase==='snapped'?'線斷了！':'');
 // The button in a hint is drawn as a key, not spelled out in the sentence.
 const hintParts=$derived(hint.split(button));
 const caught=$derived(Object.keys(log.records).length);
 const stars=(n:number)=>'★'.repeat(n)+'☆'.repeat(3-n);
</script>
<div class="fishing gh-root" class:touch={$inputStatus.device==='touch'} role="region" aria-label="釣魚">
 <div class="dex gh-plate" aria-label="魚圖鑑"><span class="gh-tag"><small>FISH LOG</small><span>魚圖鑑</span></span><b class="gh-number">{caught}</b><span class="gh-label">／ {FISH.length}</span></div>
 {#if view}
  {#if view.phase==='charging'}<div class="power gh-plate" aria-label="拋竿力道"><i style:height={`${view.power*100}%`}></i><span class="gh-label">力道</span></div>{/if}
  {#if view.phase==='reeling'}
   <div class="reel gh-plate">
    <div class="gauge tension" class:danger={view.tension>.8} aria-label="線的張力"><span class="gh-label">張力</span><div><i style:width={`${Math.min(1,view.tension)*100}%`}></i></div></div>
    <div class="gauge line" aria-label="魚的距離"><span class="gh-label">距離</span><div><i style:width={`${Math.min(1,view.distance)*100}%`}></i></div></div>
   </div>
  {/if}
  {#if call}{#key call}<p class="call gh-call" class:bite={view.phase==='bite'}>{call}</p>{/key}{/if}
  {#if view.phase==='caught'&&view.fish}
   <div class="catch gh-plate gh-card" aria-live="polite">
    <p class="gh-eyebrow">CAUGHT · {stars(view.fish.species.stars)}</p>
    <h2 class="gh-title">{view.fish.species.name}</h2>
    <p class="size gh-number">{view.fish.size}<small> 公分</small></p>
    {#if news}<p class="gh-body"><em>{news}</em></p>{/if}
    <div class="gh-rule" aria-hidden="true"><span></span><i></i><span></span></div>
    <p class="gh-body note">{view.fish.species.note}</p>
   </div>
  {/if}
  {#if hint}<p class="hint">{#each hintParts as part,i}{#if i}<kbd class="gh-key" class:round={button.length===1} class:word={button.length>3}>{button}</kbd>{/if}{part}{/each}</p>{/if}
 {/if}
 {#if $inputStatus.device!=='touch'}<p class="help gh-help"><Controls controls={[{keys:[button],does:'拋竿／收線'},{keys:[leave],does:'收竿離開'}]}/></p>
 <button class="leave gh-action" onclick={onClose}><span>收竿</span></button>{/if}
</div>
<style>
 .dex{position:absolute;top:24px;right:max(28px,3cqw);display:flex;align-items:center;gap:12px;padding:0 20px 0 0;min-height:52px;white-space:nowrap;transform-origin:right top}
 .power{position:absolute;right:max(40px,6cqw);top:50%;translate:0 -50%;transform-origin:right center;width:28px;height:220px;padding:4px;display:flex;align-items:flex-end}
 .power i{display:block;width:100%;background:linear-gradient(#63b7ff,#3860ff)}
 .power span{position:absolute;top:100%;left:50%;translate:-50% 0;margin-top:8px;white-space:nowrap;color:white;text-shadow:0 1px 3px #0a1440aa}
 .reel{position:absolute;left:50%;bottom:150px;translate:-50% 0;transform-origin:center bottom;display:grid;gap:10px;width:min(460px,calc(80cqw / var(--gh-scale,1)));padding:14px 20px}
 .gauge{display:grid;grid-template-columns:3em 1fr;align-items:center;gap:10px}
 .gauge div{height:12px;background:#d5e2f7;box-shadow:inset 0 0 0 1px #99baff99;overflow:hidden}
 .gauge i{display:block;height:100%;transition:width .08s linear}
 .tension i{background:linear-gradient(90deg,#63b7ff,#3860ff 60%,#e0446a)}
 .tension.danger div{box-shadow:inset 0 0 0 2px #e0446a;animation:shake .12s linear infinite}
 .line i{background:linear-gradient(90deg,#99baff,#326bff)}
 .call{top:28%}
 .call.bite{font-size:96px}
 .catch{position:absolute;top:16%;left:50%;translate:-50% 0;min-width:min(340px,calc(86cqw / var(--gh-scale,1)));max-width:min(520px,calc(90cqw / var(--gh-scale,1)));pointer-events:none}
 .size small{font:500 15px var(--font-body);letter-spacing:.1em;color:#566b99}
 .note{font-size:13px}
 .hint{position:absolute;left:0;right:0;bottom:104px;margin:0;text-align:center;color:white;font:600 20px var(--font-body);letter-spacing:.06em;text-shadow:0 0 2px #1f45ff,0 0 10px #2f6bffaa,0 2px 4px #0a144066}
 /* On touch the leave button has the top right corner, and the hint and the rod button say the rest. */
 .touch .dex{right:auto;left:max(28px,3cqw);transform-origin:left top}
 .touch .hint{bottom:40px;font-size:max(20px,calc(15px / var(--ui-scale,1)))}
 .touch .hint .gh-key{font-size:.8em;height:1.6em;min-width:1.6em}
 .help{bottom:40px}
 .leave{position:absolute;right:max(28px,3cqw);bottom:36px;min-width:120px;scale:var(--gh-scale,1);transform-origin:right bottom}
 @keyframes shake{0%,100%{transform:none}50%{transform:translateX(2px)}}
 @media(prefers-reduced-motion:reduce){.tension.danger div{animation:none}}
</style>
