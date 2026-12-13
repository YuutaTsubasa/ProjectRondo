<script lang="ts">
 import {inputStatus} from '../input/deviceInput';
 import {inputHint} from '../input/hints';
 import {formatLetterTime} from './letterTime';
 let {left,total,seconds,par,officeName='白石郵政'}:{left:number;total:number;seconds:number;par:number;officeName?:string}=$props();
 const leave=$derived($inputStatus.device==='gamepad'?($inputStatus.family==='playstation'?'OPTIONS':'START'):$inputStatus.device==='touch'?'暫停':'Esc');
 const sheet=$derived($inputStatus.device==='touch'?'地圖鍵':inputHint('M',$inputStatus));
 const over=$derived(seconds>par);
</script>
<section class="letters" aria-label="送信進度">
 <header><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 3h28v18H2zM2 3l14 10L30 3"/></svg>送信中 · {officeName}</header>
 <p class="left" aria-label={`剩餘信件 ${left} 封，共 ${total} 封`}><b>{left}</b><small>/ {total} 封</small></p>
 <p class="clock" class:over aria-label={`經過時間 ${formatLetterTime(seconds)}，標準時間 ${formatLetterTime(par)}`}><span>{formatLetterTime(seconds)}</span><small>標準 {formatLetterTime(par)}</small></p>
 <p class="help">{sheet} 路線單　{leave} 退回信件</p>
</section>
<style>
 .letters{position:fixed;right:max(65px,5.3cqw);top:calc(27px + 110px * 1.4);width:230px;box-sizing:border-box;padding:12px 16px 10px;pointer-events:none;color:#fffdf4;font-family:var(--font-body);background:linear-gradient(#173d74f2,#0f2b55f2);border:1px solid #f2c64a;border-left:3px solid #f2c64a;box-shadow:0 6px 20px #04142b40}
 header{display:flex;align-items:center;gap:9px;font-size:13px;letter-spacing:2px;color:#f8e3a4}
 header svg{width:22px;height:17px;fill:none;stroke:#f2c64a;stroke-width:2;stroke-linejoin:round}
 .left{margin:6px 0 0;display:flex;align-items:baseline;gap:8px}
 .left b{font-size:40px;line-height:1;color:#ffe48a;font-variant-numeric:tabular-nums}
 .left small{font-size:15px;letter-spacing:1px}
 .clock{margin:4px 0 0;display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-variant-numeric:tabular-nums}
 .clock span{font-size:26px;letter-spacing:1px}
 .clock small{font-size:13px;color:#d7e3f3}
 .clock.over span{color:#ffb4a3}
 .help{margin:8px 0 0;padding-top:7px;border-top:1px solid #f2c64a55;font-size:12px;letter-spacing:1px;color:#d7e3f3}
</style>
