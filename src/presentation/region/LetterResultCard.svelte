<script lang="ts">
 import type {LetterResult,Route} from '../../domain/post/letterRound';
 import {regionModal} from './regionModal';
 import {formatLetterTime} from './letterTime';
 let {result,names,record,total,officeName='白石郵政',onClose}:{result:LetterResult;officeName?:string;names:readonly string[];record:boolean;total:number;onClose:()=>void}=$props();
 const titleId=$props.id();
 const same=$derived(result.yours.order.join()===result.best.order.join());
 const GRADE_WORDS={S:'完美的路線！',A:'送得很順',B:'平安送達',C:'下次換個順序試試'} as const;
 const metres=(route:Route)=>`${Math.round(route.length)} m`;
 function key(event:KeyboardEvent){
  event.stopPropagation();
  if(event.key==='Escape'||event.key==='Enter'){event.preventDefault();onClose();}
 }
</script>
<div class="letter-result" role="dialog" aria-modal="true" aria-labelledby={titleId} tabindex="-1" use:regionModal onkeydown={key} onkeyup={event=>event.stopPropagation()}>
 <section class="card">
  <p class="eyebrow">LETTER ROUND · {officeName}</p>
  <h2 id={titleId}>送信完成</h2>
  <p class="grade"><small>評價</small><b>{result.grade}</b><span>{GRADE_WORDS[result.grade]}</span></p>
  <dl class="times">
   <div><dt>用時</dt><dd>{formatLetterTime(result.seconds)}</dd></div>
   <div><dt>標準時間</dt><dd>{formatLetterTime(result.par)}</dd></div>
   <div class="pay"><dt>郵資</dt><dd>+{result.pay}<small>累計 {total}</small></dd></div>
  </dl>
  {#if record}<p class="record">最佳紀錄！</p>{/if}
  <div class="routes">
   <section aria-label="你的路線"><h3>你的路線 <small>{metres(result.yours)}</small></h3><ol>{#each result.yours.order as stop}<li>{names[stop]}</li>{/each}</ol></section>
   <section aria-label="最短路線"><h3>最短路線 <small>{metres(result.best)}</small></h3><ol>{#each result.best.order as stop}<li>{names[stop]}</li>{/each}</ol></section>
  </div>
  <p class="note">{same?'和最短路線一樣！':'每輪的人家都不同，標準時間依這一輪的最短路線計算。'}</p>
  <button data-game-entry onclick={onClose}>收下郵資</button>
 </section>
</div>
<style>
 .letter-result{position:fixed;inset:0;display:grid;place-items:center;background:#0a183080;font-family:var(--font-body);color:#fffdf4;outline:none;animation:fade .25s ease-out both}
 .card{width:min(620px,88vw);box-sizing:border-box;padding:22px 30px 24px;background:linear-gradient(#173d74,#0f2b55);border:2px solid #f2c64a;box-shadow:0 14px 50px #04142b80;text-align:center}
 .eyebrow{margin:0;font-size:12px;letter-spacing:4px;color:#f8e3a4}
 h2{margin:6px 0 10px;font-size:28px;font-weight:700;letter-spacing:6px}
 .grade{display:flex;align-items:center;justify-content:center;gap:16px;margin:0}
 .grade small{font-size:13px;letter-spacing:2px;color:#d7e3f3}
 .grade b{font:800 76px/1 var(--font-body);color:#ffe48a;text-shadow:0 0 18px #f2c64a88}
 .grade span{font-size:18px;letter-spacing:3px}
 .times{display:flex;justify-content:center;gap:34px;margin:12px 0 0}
 .times div{display:flex;flex-direction:column;gap:2px}
 dt{font-size:12px;letter-spacing:2px;color:#d7e3f3}
 dd{margin:0;font-size:24px;font-variant-numeric:tabular-nums}
 .pay dd{color:#ffe48a}.pay small{display:block;font-size:12px;color:#d7e3f3}
 .record{margin:8px 0 0;color:#ffe48a;font-weight:700;letter-spacing:3px}
 .routes{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:16px 0 0;text-align:left}
 .routes section{background:#0a1f4099;border:1px solid #f2c64a55;padding:10px 14px}
 h3{margin:0 0 6px;font-size:15px;letter-spacing:2px;display:flex;justify-content:space-between}
 h3 small{font-size:13px;color:#d7e3f3;font-weight:400}
 ol{margin:0;padding-left:1.4em;font-size:14px;line-height:1.7}
 .note{margin:12px 0 0;font-size:13px;color:#d7e3f3}
 button{margin-top:16px;padding:10px 34px;border:2px solid #f2c64a;background:#2a5ea8;color:inherit;font:700 17px var(--font-body);letter-spacing:4px;cursor:pointer}
 button:hover{background:#3a74c8}
 button:focus-visible{outline:2px solid #fffdf4;outline-offset:4px}
 @keyframes fade{from{opacity:0}to{opacity:1}}
 @media(prefers-reduced-motion:reduce){.letter-result{animation:none}}
</style>
