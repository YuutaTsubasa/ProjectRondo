<script lang="ts">
 import {formatLetterTime} from './letterTime';
 import './gameHud.css';
 /** A parcel on its way to another town's post office: where it is going, and the clock against par. */
 let {to,goods,seconds,par}:{to:string;goods:string;seconds:number;par:number}=$props();
 const over=$derived(seconds>par);
</script>
<div class="gh-root">
 <section class="parcel gh-plate gh-tracker" aria-label="包裹運送">
  <header class="gh-tag"><small>PARCEL</small><span>包裹運送</span></header>
  <div class="gh-tracker-body">
   <p class="to"><span class="gh-label">寄往</span>{to}</p>
   <p class="goods">{goods}</p>
   <p class="gh-clock" class:over aria-label={`經過時間 ${formatLetterTime(seconds)}，標準時間 ${formatLetterTime(par)}`}><span>{formatLetterTime(seconds)}</span><span class="gh-label">標準 {formatLetterTime(par)}</span></p>
   <p class="gh-label gh-tracker-hint">按住衝刺跑大路最快</p>
  </div>
 </section>
</div>
<style>
 .to{display:flex;align-items:baseline;gap:8px;font:600 17px/1.5 'Rondo Chapter Serif','Noto Serif TC',serif;letter-spacing:.12em;color:#122552}
 .goods{font-size:13px;line-height:1.5;letter-spacing:.08em;color:#566b99}
</style>
