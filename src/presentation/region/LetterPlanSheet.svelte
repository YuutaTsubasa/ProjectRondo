<script lang="ts">
 import type {LetterRound} from '../../domain/post/letterRound';
 import type {RegionPoint} from '../../domain/region/regionObjectives';
 import InputHint from '../input/InputHint.svelte';
 import {regionModal} from './regionModal';
 import {formatLetterTime} from './letterTime';
 import {letterSheetFrame} from './letterSheet';
 import type {MapPoint} from './hudGuide';
 import atlas from '../../content/regionAtlas.json';
 import continent from '../../content/continentAtlas.json';
 import './gameHud.css';
 /**
  * 白石郵政's route sheet: every house in the round on one north-up map, numbered, with the post office. It opens
  * when the letters are handed over and the clock waits for 出發, so the route is planned before it is run; during
  * the round it opens again (M) with the delivered ones ticked and the player's place, and the clock stops while
  * it is open.
  */
 let {round,office,officeName='白石郵政',position,started,seconds,onDepart,onReturn,onClose}:{round:LetterRound;office:MapPoint;officeName?:string;position:RegionPoint;started:boolean;seconds:number;onDepart:()=>void;onReturn:()=>void;onClose:()=>void}=$props();
 const titleId=$props.id();
 /** Metres around the outermost stops: the marks are drawn about 12 m across on a city-wide sheet. */
 const ASPECT=1.35,MARGIN=28;
 const frame=$derived(letterSheetFrame([office,...round.addresses,...(started?[position]:[])],ASPECT,MARGIN));
 /** Marks are drawn at a fixed size on the sheet, whatever the zoom. */
 const unit=$derived(frame.width/100);
 const done=(i:number)=>round.delivered.includes(i);
 function key(event:KeyboardEvent){
  event.stopPropagation();
  const k=event.key.toLowerCase();
  // Enter on a focused button is that button's; elsewhere on the sheet it sets off, or carries on.
  if(k==='enter'&&event.target instanceof HTMLButtonElement)return;
  const act=started?(k==='escape'||k==='m'||k==='enter')&&onClose:k==='escape'?onReturn:k==='enter'&&onDepart;
  if(!act)return;
  event.preventDefault();if(!event.repeat)act();
 }
</script>
<div class="letter-plan" role="dialog" aria-modal="true" aria-labelledby={titleId} tabindex="-1" use:regionModal onkeydown={key} onkeyup={event=>event.stopPropagation()}>
 <section class="sheet gh-plate">
  <header>
   <p class="gh-eyebrow">ROUTE SHEET · {officeName}</p>
   <h2 class="gh-title" id={titleId}>送信路線單</h2>
   <p class="gh-body lead">{started?`還有 ${round.addresses.length-round.delivered.length} 封 · 看路線單時計時暫停`:`${round.addresses.length} 封信 · 按「出發」才開始計時，先想好順序`}</p>
  </header>
  <svg class="map" viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`} role="img" aria-label={`送信地圖，北方朝上：郵局與 ${round.addresses.length} 戶收件人家`}>
   <!-- The continent under the city, so a sheet opened out in the fields is not blank around the player. -->
   <image href={`${continent.image}?v=${continent.sha256.slice(0,12)}`} x={-continent.bounds.maxX} y={-continent.bounds.maxZ} width={continent.bounds.maxX-continent.bounds.minX} height={continent.bounds.maxZ-continent.bounds.minZ}/>
   <image href={`${atlas.image}?v=${atlas.sha256.slice(0,12)}`} x={-atlas.bounds.maxX} y={-atlas.bounds.maxZ} width={atlas.bounds.maxX-atlas.bounds.minX} height={atlas.bounds.maxZ-atlas.bounds.minZ}/>
   <g class="office" transform={`translate(${-office.x} ${-office.z}) scale(${unit})`}>
    <rect x="-3.4" y="-3.4" width="6.8" height="6.8"/><text y="1.5">郵</text>
   </g>
   {#each round.addresses as a,i}
    <g class="stop" class:done={done(i)} transform={`translate(${-a.x} ${-a.z}) scale(${unit})`}>
     <circle r="3.2"/><text y="1.4">{done(i)?'✓':i+1}</text>
    </g>
   {/each}
   {#if started}<g class="you" transform={`translate(${-position.x} ${-position.z}) scale(${unit})`}><circle r="2.2"/><circle r="4" class="halo"/></g>{/if}
   <text class="north" x={frame.x+frame.width-unit*4} y={frame.y+unit*6} font-size={unit*4}>N↑</text>
  </svg>
  <aside>
   <ol>
    {#each round.addresses as a,i}<li class:done={done(i)}><b>{i+1}</b><span>{a.name}</span>{#if done(i)}<small>已送達</small>{/if}</li>{/each}
   </ol>
   <dl>
    <div><dt>標準時間</dt><dd>{formatLetterTime(round.par)}</dd></div>
    {#if started}<div><dt>經過時間</dt><dd>{formatLetterTime(seconds)}</dd></div>{/if}
   </dl>
   <p class="legend"><span class="key office-key">郵</span>郵局（起點）<span class="key stop-key">1</span>收件人家{#if started}<span class="key you-key"></span>你的位置{/if}</p>
   <div class="actions">
    {#if started}
     <button class="gh-action primary" data-game-entry onclick={onClose}><span><kbd><InputHint label="M"/></kbd>繼續送信</span></button>
    {:else}
     <button class="gh-action primary" data-game-entry onclick={onDepart}><span>出發 · 開始計時</span></button>
     <button class="gh-action" onclick={onReturn}><span><kbd><InputHint label="Esc"/></kbd>退回信件</span></button>
    {/if}
   </div>
  </aside>
 </section>
</div>
<style>
 .letter-plan{position:fixed;inset:0;z-index:20;display:grid;place-items:center;padding:24px 16px;box-sizing:border-box;background:linear-gradient(110deg,#08142d66,#1427463b 52%,#09162e66);font-family:var(--font-body);outline:none;animation:fade .25s ease-out both}
 .sheet{display:grid;grid-template-columns:minmax(0,1fr) 280px;grid-template-rows:auto 1fr;gap:14px 24px;width:min(1080px,100%);max-height:100%;padding:22px 28px 24px}
 header{grid-column:1/-1}
 header .gh-eyebrow{padding-left:0}
 header .gh-title{margin:2px 0 0;padding-left:0;font-size:24px}
 .lead{font-size:14px;line-height:1.7}
 .map{display:block;width:100%;height:auto;max-height:70vh;aspect-ratio:1.35;background:#dfe9f8;box-shadow:0 0 0 1px #99baff99,0 4px 14px #07163122}
 .map image{filter:saturate(.75) brightness(.98)}
 .office rect{fill:#c9423a;stroke:white;stroke-width:.8}
 .office text,.stop text{fill:white;font:800 4.2px var(--font-body);text-anchor:middle}
 .stop circle{fill:#326bff;stroke:white;stroke-width:.8}
 .stop.done circle{fill:#9aabcc}
 .you circle{fill:white;stroke:#1f45ff;stroke-width:.9}.you .halo{fill:none;stroke:#1f45ff;stroke-width:.5;opacity:.6}
 .north{fill:#122552;stroke:white;stroke-width:.25em;paint-order:stroke;text-anchor:end;font-family:var(--font-headline);font-weight:700}
 aside{display:flex;flex-direction:column;gap:12px;min-height:0;color:#122552}
 ol{list-style:none;margin:0;padding:0;display:grid;gap:6px;overflow-y:auto;scrollbar-width:thin}
 li{display:flex;align-items:center;gap:10px;padding:7px 10px;background:#ffffffa6;box-shadow:inset 0 0 0 1px #99baff57;font-size:15px;letter-spacing:.08em}
 li b{display:grid;place-items:center;width:24px;height:24px;flex:none;border-radius:50%;background:linear-gradient(135deg,#3860ff,#326bff 60%,#63b7ff);color:white;font:700 13px var(--font-headline)}
 li small{margin-left:auto;font-size:11px;letter-spacing:.12em;color:#566b99}
 li.done{opacity:.55}li.done b{background:#9aabcc}
 dl{margin:0;display:grid;gap:4px;padding:8px 0;border-block:1px solid #99baff66}
 dl div{display:flex;align-items:baseline;justify-content:space-between}
 dt{font:600 11px/1.5 var(--font-body);letter-spacing:.2em;color:#566b99}
 dd{margin:0;font:700 20px/1.2 var(--font-headline);font-variant-numeric:tabular-nums;letter-spacing:.04em}
 .legend{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:12px;color:#566b99}
 .key{display:inline-grid;place-items:center;width:16px;height:16px;font-size:10px;font-weight:800;color:white}
 .office-key{background:#c9423a}.stop-key{border-radius:50%;background:#326bff}.you-key{border-radius:50%;width:10px;height:10px;background:white;border:2px solid #1f45ff}
 .actions{margin-top:auto;display:grid;gap:12px;padding:0 8px}
 .actions .gh-action{width:100%;min-width:0}
 .gh-action>span{display:flex;align-items:center;justify-content:center;gap:10px}
 kbd{background:#122552;color:white;font:700 10px var(--font-body);letter-spacing:0;padding:2px 5px;border-radius:2px}
 .primary kbd{background:white;color:#1f45ff}
 @keyframes fade{from{opacity:0}to{opacity:1}}
 @media(prefers-reduced-motion:reduce){.letter-plan{animation:none}}
 @media(max-width:760px){.sheet{grid-template-columns:1fr;overflow-y:auto}}
</style>
