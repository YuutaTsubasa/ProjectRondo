<script lang="ts">
 import {formatLetterTime} from './letterTime';
 /** A parcel on its way to another town's post office: where it is going, and the clock against par. */
 let {to,goods,seconds,par}:{to:string;goods:string;seconds:number;par:number}=$props();
 const over=$derived(seconds>par);
</script>
<section class="parcel" aria-label="包裹運送">
 <header><svg viewBox="0 0 32 28" aria-hidden="true"><path d="M3 8l13-6 13 6v13l-13 6-13-6zM3 8l13 6 13-6M16 14v13"/></svg>包裹 · 寄往{to}</header>
 <p class="goods">{goods}</p>
 <p class="clock" class:over aria-label={`經過時間 ${formatLetterTime(seconds)}，標準時間 ${formatLetterTime(par)}`}><span>{formatLetterTime(seconds)}</span><small>標準 {formatLetterTime(par)}</small></p>
 <p class="help">按住衝刺跑大路最快</p>
</section>
<style>
 .parcel{position:fixed;right:max(65px,5.3cqw);top:calc(27px + 110px * 1.4);width:230px;box-sizing:border-box;padding:12px 16px 10px;pointer-events:none;color:#fffdf4;font-family:var(--font-body);background:linear-gradient(#173d74f2,#0f2b55f2);border:1px solid #f2c64a;border-left:3px solid #f2c64a;box-shadow:0 6px 20px #04142b40}
 header{display:flex;align-items:center;gap:9px;font-size:13px;letter-spacing:2px;color:#f8e3a4}
 header svg{width:22px;height:19px;fill:none;stroke:#f2c64a;stroke-width:2;stroke-linejoin:round}
 .goods{margin:6px 0 0;font-size:15px;letter-spacing:1px}
 .clock{margin:4px 0 0;display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-variant-numeric:tabular-nums}
 .clock span{font-size:26px;letter-spacing:1px}
 .clock small{font-size:13px;color:#d7e3f3}
 .clock.over span{color:#ffb4a3}
 .help{margin:8px 0 0;padding-top:7px;border-top:1px solid #f2c64a55;font-size:12px;letter-spacing:1px;color:#d7e3f3}
</style>
