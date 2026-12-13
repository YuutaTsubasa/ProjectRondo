<script lang="ts">
 import type {LetterResult,Route} from '../../domain/post/letterRound';
 import {regionModal} from './regionModal';
 import {formatLetterTime} from './letterTime';
 import './gameHud.css';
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
 <section class="card gh-plate gh-card">
  <p class="gh-eyebrow">LETTER ROUND · {officeName}</p>
  <h2 class="gh-title" id={titleId}>送信完成</h2>
  <p class="gh-grade" aria-label={`評價 ${result.grade}`}><span></span><b>{result.grade}</b></p>
  <p class="gh-body">{GRADE_WORDS[result.grade]}{#if record}　<em>最佳紀錄！</em>{/if}</p>
  <dl class="times">
   <div><dt class="gh-label">用時</dt><dd>{formatLetterTime(result.seconds)}</dd></div>
   <div><dt class="gh-label">標準時間</dt><dd>{formatLetterTime(result.par)}</dd></div>
   <div class="pay"><dt class="gh-label">郵資</dt><dd>+{result.pay}<small>累計 {total}</small></dd></div>
  </dl>
  <div class="gh-rule" aria-hidden="true"><span></span><i></i><span></span></div>
  <div class="routes">
   <section aria-label="你的路線"><h3>你的路線 <small>{metres(result.yours)}</small></h3><ol>{#each result.yours.order as stop}<li>{names[stop]}</li>{/each}</ol></section>
   <section class:best={!same} aria-label="最短路線"><h3>最短路線 <small>{metres(result.best)}</small></h3><ol>{#each result.best.order as stop}<li>{names[stop]}</li>{/each}</ol></section>
  </div>
  <p class="gh-body note">{same?'和最短路線一樣！':'每輪的人家都不同，標準時間依這一輪的最短路線計算。'}</p>
  <div class="gh-actions"><button class="gh-action primary" data-game-entry onclick={onClose}><span>收下郵資</span></button></div>
 </section>
</div>
<style>
 .letter-result{position:fixed;inset:0;display:grid;place-items:center;padding:24px 16px;box-sizing:border-box;background:linear-gradient(110deg,#08142d55,#1427462b 52%,#09162e55);font-family:var(--font-body);outline:none;animation:fade .25s ease-out both}
 .card{width:min(640px,100%);max-height:100%;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:26px 40px 28px}
 .times{display:flex;justify-content:center;gap:40px;margin:0}
 .times div{display:flex;flex-direction:column;gap:2px}
 dd{margin:0;font:700 24px/1.2 var(--font-headline);font-variant-numeric:tabular-nums;letter-spacing:.04em;color:#122552}
 .pay dd{color:#1f45ff}.pay small{display:block;font:500 11px/1.5 var(--font-body);letter-spacing:.12em;color:#566b99}
 .routes{display:grid;grid-template-columns:1fr 1fr;gap:16px;width:100%;text-align:left}
 .routes section{padding:10px 14px;background:#ffffff99;box-shadow:inset 0 0 0 1px #99baff57}
 .routes section.best{box-shadow:inset 3px 0 0 #326bff,inset 0 0 0 1px #99baff57}
 h3{margin:0 0 6px;display:flex;justify-content:space-between;font:600 15px/1.5 'Rondo Chapter Serif','Noto Serif TC',serif;letter-spacing:.14em;color:#122552}
 h3 small{font:500 12px/1.9 var(--font-headline);letter-spacing:.04em;color:#566b99}
 ol{margin:0;padding-left:1.4em;font-size:14px;line-height:1.75;letter-spacing:.06em;color:#122552}
 ol ::marker{color:#326bff;font-weight:700}
 .note{font-size:13px}
 @keyframes fade{from{opacity:0}to{opacity:1}}
 @media(prefers-reduced-motion:reduce){.letter-result{animation:none}}
 @media(max-width:560px){.routes{grid-template-columns:1fr}.card{padding:22px 20px}}
</style>
