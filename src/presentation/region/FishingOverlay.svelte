<script lang="ts">
 import type {FishingView} from './coveFishing';
 import {FISH,type FishingLog} from '../../domain/fishing/fishing';
 import {inputStatus} from '../input/deviceInput';
 let {view,log,news,onClose}:{view:FishingView|null;log:FishingLog;news:string;onClose:()=>void}=$props();
 const button=$derived($inputStatus.device==='gamepad'?($inputStatus.family==='playstation'?'✕':'A'):$inputStatus.device==='touch'?'釣竿鈕':'空白鍵');
 const leave=$derived($inputStatus.device==='gamepad'?($inputStatus.family==='playstation'?'OPTIONS':'START'):$inputStatus.device==='touch'?'✕ 收竿':'Esc');
 const hint=$derived(!view?'':view.phase==='ready'?`按住 ${button} 蓄力，放開拋竿`:view.phase==='charging'?'放開拋竿！':view.phase==='casting'?'':view.phase==='waiting'?'等浮標沉下去……':view.phase==='bite'?`上鉤了！按 ${button}`:view.phase==='reeling'?(view.running?'魚在掙扎！先放開，別讓線斷了':`按住 ${button} 收線，線太緊就放開`):'');
 const call=$derived(!view?'':view.phase==='bite'?'！':view.phase==='escaped'?'魚跑掉了……':view.phase==='snapped'?'線斷了！':'');
 const caught=$derived(Object.keys(log.records).length);
 const stars=(n:number)=>'★'.repeat(n)+'☆'.repeat(3-n);
</script>
<div class="fishing" role="region" aria-label="釣魚">
 <div class="dex" aria-label="魚圖鑑">魚圖鑑 <b>{caught}</b> / {FISH.length}</div>
 {#if view}
  {#if view.phase==='charging'}<div class="power" aria-label="拋竿力道"><i style:height={`${view.power*100}%`}></i><span>力道</span></div>{/if}
  {#if view.phase==='reeling'}
   <div class="reel">
    <div class="gauge tension" class:danger={view.tension>.8} aria-label="線的張力"><span>張力</span><div><i style:width={`${Math.min(1,view.tension)*100}%`}></i></div></div>
    <div class="gauge line" aria-label="魚的距離"><span>距離</span><div><i style:width={`${Math.min(1,view.distance)*100}%`}></i></div></div>
   </div>
  {/if}
  {#if call}<p class="call" class:bite={view.phase==='bite'}>{call}</p>{/if}
  {#if view.phase==='caught'&&view.fish}
   <div class="catch" aria-live="polite">
    <small>{stars(view.fish.species.stars)}</small>
    <h2>{view.fish.species.name}</h2>
    <p class="size">{view.fish.size} 公分</p>
    {#if news}<p class="news">{news}</p>{/if}
    <p class="note">{view.fish.species.note}</p>
   </div>
  {/if}
  {#if hint}<p class="hint">{hint}</p>{/if}
 {/if}
 <p class="help">{leave} 收竿離開</p>
 {#if $inputStatus.device!=='touch'}<button class="leave" onclick={onClose}>收竿</button>{/if}
</div>
<style>
 .fishing{position:fixed;inset:0;pointer-events:none;color:#fffdf4;font-family:var(--font-body);text-shadow:0 2px 6px #06204a99}
 .dex{position:absolute;top:24px;right:max(28px,3cqw);padding:8px 16px;background:linear-gradient(#1d5fb0e6,#123f7de6);border:2px solid #ffe066;border-radius:4px;font-size:16px;letter-spacing:2px}
 .dex b{font-size:22px;color:#ffe066}
 .power{position:absolute;right:max(40px,6cqw);top:50%;transform:translateY(-50%);width:26px;height:220px;border:2px solid #ffe066;background:#0b1f3a99;display:flex;align-items:flex-end}
 .power i{display:block;width:100%;background:linear-gradient(#ffe066,#ff8a3d)}
 .power span{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:6px;font-size:14px;white-space:nowrap}
 .reel{position:absolute;left:50%;bottom:110px;transform:translateX(-50%);display:grid;gap:10px;width:min(460px,80vw)}
 .gauge{display:grid;grid-template-columns:3em 1fr;align-items:center;gap:10px;font-size:15px;letter-spacing:2px}
 .gauge div{height:16px;border:2px solid #fff6c9;background:#0b1f3a99;border-radius:2px;overflow:hidden}
 .gauge i{display:block;height:100%;transition:width .08s linear}
 .tension i{background:linear-gradient(90deg,#5fd08a,#ffe066 65%,#ff5a3d)}
 .tension.danger div{border-color:#ff5a3d;animation:shake .12s linear infinite}
 .line i{background:#9fd0ff}
 .call{position:absolute;top:28%;left:0;right:0;margin:0;text-align:center;font:800 54px var(--font-body);letter-spacing:6px;color:#ffe066;animation:pop .3s ease-out both}
 .call.bite{font-size:96px}
 .catch{position:absolute;top:18%;left:50%;transform:translateX(-50%);min-width:280px;padding:16px 28px;text-align:center;background:linear-gradient(#1d5fb0ee,#123f7dee);border:2px solid #ffe066;border-radius:4px;animation:pop .35s ease-out both}
 .catch small{color:#ffe066;letter-spacing:4px;font-size:16px}
 .catch h2{margin:4px 0;font:800 40px var(--font-body);letter-spacing:6px}
 .size{margin:0;font-size:22px}
 .news{margin:6px 0 0;color:#ffe066;font-weight:700;letter-spacing:3px}
 .note{margin:8px 0 0;font-size:14px;opacity:.9}
 .hint{position:absolute;left:0;right:0;bottom:64px;margin:0;text-align:center;font-size:20px;letter-spacing:3px}
 .help{position:absolute;left:max(40px,3cqw);bottom:24px;margin:0;font-size:14px;letter-spacing:1px;background:#0b1f3a80;padding:6px 12px;border-radius:3px}
 .leave{position:absolute;right:max(28px,3cqw);bottom:24px;pointer-events:auto;padding:8px 20px;border:2px solid #ffe066;background:#1d5fb0e6;color:inherit;font:700 16px var(--font-body);letter-spacing:3px;cursor:pointer}
 .leave:hover,.leave:focus-visible{background:#2f7fe0;outline:none}
 @keyframes pop{from{opacity:0;transform:translateX(-50%) scale(1.3)}to{opacity:1;transform:translateX(-50%)}}
 .call{animation-name:popc}@keyframes popc{from{opacity:0;transform:scale(1.4)}to{opacity:1;transform:none}}
 @keyframes shake{0%,100%{transform:none}50%{transform:translateX(2px)}}
 @media(prefers-reduced-motion:reduce){.call,.catch,.tension.danger div{animation:none}}
</style>
