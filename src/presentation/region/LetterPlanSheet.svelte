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
 <section class="sheet">
  <header>
   <p class="eyebrow">ROUTE SHEET · {officeName}</p>
   <h2 id={titleId}>送信路線單</h2>
   <p class="lead">{started?`還有 ${round.addresses.length-round.delivered.length} 封 · 看路線單時計時暫停`:`${round.addresses.length} 封信 · 按「出發」才開始計時，先想好順序`}</p>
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
     <button data-game-entry onclick={onClose}><kbd><InputHint label="M"/></kbd>繼續送信</button>
    {:else}
     <button data-game-entry class="primary" onclick={onDepart}>出發 · 開始計時</button>
     <button onclick={onReturn}><kbd><InputHint label="Esc"/></kbd>退回信件</button>
    {/if}
   </div>
  </aside>
 </section>
</div>
<style>
 .letter-plan{position:fixed;inset:0;z-index:20;display:grid;place-items:center;background:#0a183099;font-family:var(--font-body);color:#fffdf4;outline:none;animation:fade .25s ease-out both}
 .sheet{display:grid;grid-template-columns:minmax(0,1fr) 270px;grid-template-rows:auto 1fr;gap:12px 20px;width:min(1080px,92vw);max-height:90vh;box-sizing:border-box;padding:20px 24px 22px;background:linear-gradient(#173d74,#0f2b55);border:2px solid #f2c64a;box-shadow:0 14px 50px #04142b80}
 header{grid-column:1/-1}
 .eyebrow{margin:0;font-size:12px;letter-spacing:4px;color:#f8e3a4}
 h2{margin:4px 0 2px;font-size:26px;letter-spacing:6px}
 .lead{margin:0;font-size:14px;letter-spacing:1px;color:#d7e3f3}
 .map{display:block;width:100%;height:auto;max-height:70vh;aspect-ratio:1.35;border:1px solid #f2c64a88;background:#1d3553}
 .map image{filter:grayscale(.35) brightness(.8)}
 .office rect{fill:#b0302a;stroke:#fff6d8;stroke-width:.7}
 .office text,.stop text{fill:#fffdf4;font:800 4.2px var(--font-body);text-anchor:middle}
 .stop circle{fill:#f2c64a;stroke:#23406e;stroke-width:.8}
 .stop text{fill:#173d74}
 .stop.done circle{fill:#7d8ea6;stroke:#d7e3f3}
 .stop.done text{fill:#fffdf4}
 .you circle{fill:#c5eeff;stroke:#448cff;stroke-width:.8}.you .halo{fill:none;stroke:#7fb6ff;stroke-width:.5}
 .north{fill:#fffdf4;text-anchor:end;font-family:var(--font-body)}
 aside{display:flex;flex-direction:column;gap:12px;min-height:0}
 ol{list-style:none;margin:0;padding:0;display:grid;gap:6px;overflow-y:auto}
 li{display:flex;align-items:center;gap:10px;padding:7px 10px;background:#0a1f4099;border:1px solid #f2c64a55;font-size:15px;letter-spacing:1px}
 li b{display:grid;place-items:center;width:26px;height:26px;flex:none;border-radius:50%;background:#f2c64a;color:#173d74;font-size:14px}
 li small{margin-left:auto;font-size:12px;color:#d7e3f3}
 li.done{opacity:.6}li.done b{background:#7d8ea6;color:#fffdf4}
 dl{margin:0;display:grid;gap:4px}dl div{display:flex;justify-content:space-between;font-size:14px}dt{color:#d7e3f3;letter-spacing:2px}dd{margin:0;font-variant-numeric:tabular-nums;font-size:18px}
 .legend{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:12px;color:#d7e3f3}
 .key{display:inline-grid;place-items:center;width:16px;height:16px;font-size:10px;font-weight:800}
 .office-key{background:#b0302a;color:#fffdf4}.stop-key{border-radius:50%;background:#f2c64a;color:#173d74}.you-key{border-radius:50%;width:10px;height:10px;background:#c5eeff;border:2px solid #448cff}
 .actions{margin-top:auto;display:grid;gap:8px}
 button{display:flex;align-items:center;justify-content:center;gap:10px;padding:10px 16px;border:2px solid #f2c64a;background:#173d74;color:inherit;font:700 16px var(--font-body);letter-spacing:3px;cursor:pointer}
 button.primary{background:#2a5ea8;font-size:17px}
 button:hover{background:#3a74c8}
 button:focus-visible{outline:2px solid #fffdf4;outline-offset:3px}
 kbd{background:#fffdf4;color:#182d50;font:700 10px var(--font-body);padding:2px 4px;border-radius:2px}
 @keyframes fade{from{opacity:0}to{opacity:1}}
 @media(prefers-reduced-motion:reduce){.letter-plan{animation:none}}
 @media(max-width:760px){.sheet{grid-template-columns:1fr;overflow-y:auto}}
</style>
