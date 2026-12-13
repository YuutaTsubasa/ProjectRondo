<script lang="ts">
 import {inputStatus} from '../input/deviceInput';
 import {inputHint} from '../input/hints';
 import {formatLetterTime} from './letterTime';
 import './gameHud.css';
 let {left,total,seconds,par,officeName='白石郵政'}:{left:number;total:number;seconds:number;par:number;officeName?:string}=$props();
 const leave=$derived($inputStatus.device==='gamepad'?($inputStatus.family==='playstation'?'OPTIONS':'START'):$inputStatus.device==='touch'?'暫停':'Esc');
 const sheet=$derived($inputStatus.device==='touch'?'地圖鍵':inputHint('M',$inputStatus));
 const over=$derived(seconds>par);
</script>
<div class="gh-root">
 <section class="letters gh-plate gh-tracker" aria-label="送信進度">
  <header class="gh-tag"><small>LETTER ROUND</small><span>送信 · {officeName}</span></header>
  <div class="gh-tracker-body">
   <p class="left" aria-label={`剩餘信件 ${left} 封，共 ${total} 封`}><b class="gh-number">{left}</b><span class="gh-label">／ {total} 封</span></p>
   <p class="gh-clock" class:over aria-label={`經過時間 ${formatLetterTime(seconds)}，標準時間 ${formatLetterTime(par)}`}><span>{formatLetterTime(seconds)}</span><span class="gh-label">標準 {formatLetterTime(par)}</span></p>
   <p class="gh-label gh-tracker-hint">{sheet} 路線單　{leave} 退回信件</p>
  </div>
 </section>
</div>
<style>
 .left{display:flex;align-items:baseline;gap:8px}
 .left b{font-size:38px}
</style>
