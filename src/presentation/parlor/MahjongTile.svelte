<script lang="ts">
 import {tileFace,TILE_NUMBERS} from '../../domain/town/mahjongTable';
 let {code='?',width=40,marked=false}:{code?:string;width?:number;marked?:boolean}=$props();
 const face=$derived(tileFace(code));
 // Faces on a 60×80 card, after the owner's TaiwanMahjong tiles (MIT, see src/vendor/taiwan-mahjong).
 const BLUE='#1d4e89',GREEN='#1f7a3a',RED='#c1121f',PAPER='#fffaf0';
 const DOTS:Record<number,number[][]>={1:[[30,40]],2:[[30,21],[30,59]],3:[[15,15],[30,40],[45,65]],4:[[17,20],[43,20],[17,60],[43,60]],5:[[16,17],[44,17],[30,40],[16,63],[44,63]],6:[[18,14],[42,14],[18,41],[42,41],[18,66],[42,66]],7:[[13,11],[30,20],[47,29],[18,50],[42,50],[18,69],[42,69]],8:[[18,11],[42,11],[18,30],[42,30],[18,50],[42,50],[18,69],[42,69]],9:[[13,14],[30,14],[47,14],[13,40],[30,40],[47,40],[13,66],[30,66],[47,66]]};
 const STICKS:Record<number,number[][]>={2:[[30,21],[30,59]],3:[[30,21],[18,59],[42,59]],4:[[20,21],[40,21],[20,59],[40,59]],5:[[15,21],[45,21],[30,40],[15,59],[45,59]],6:[[14,21],[30,21],[46,21],[14,59],[30,59],[46,59]],7:[[30,13],[14,40],[30,40],[46,40],[14,67],[30,67],[46,67]],8:[[10,21],[24,21,22],[36,21,-22],[50,21],[10,59],[24,59,-22],[36,59,22],[50,59]],9:[[14,13],[30,13],[46,13],[14,40],[30,40],[46,40],[14,67],[30,67],[46,67]]};
 const DOT_COLOURS:Record<number,string[]>={1:[RED],2:[GREEN,BLUE],3:[BLUE,RED,GREEN],4:[BLUE,GREEN,GREEN,BLUE],5:[BLUE,GREEN,RED,GREEN,BLUE],6:[GREEN,GREEN,RED,RED,RED,RED],7:[GREEN,GREEN,GREEN,RED,RED,RED,RED]};
 const dotColour=(n:number,i:number)=>n===9?[BLUE,RED,GREEN][Math.floor(i/3)]:DOT_COLOURS[n]?.[i]??BLUE;
 const dotRadius=(n:number)=>n===1?17:n===2?11:n<=4?10:n<=6?9:7.6;
 const stickColour=(n:number,i:number)=>n===5&&i===2||n===7&&i===0||n===9&&i%3===1?RED:GREEN;
 const stickHeight=(n:number)=>n===7||n===9?22:n===5?24:32;
</script>
<span class="tile" class:back={face.kind==='back'} class:marked style:--w={`${width}px`} aria-hidden="true">
 {#if face.kind==='m'}
  <span class="man"><b>{TILE_NUMBERS[face.n-1]}</b><b>萬</b></span>
 {:else if face.kind==='p'}
  <svg viewBox="0 0 60 80">{#each DOTS[face.n] as [x,y],i}{@const r=dotRadius(face.n)}<circle cx={x} cy={y} {r} fill={dotColour(face.n,i)}/><circle cx={x} cy={y} r={r*.62} fill="none" stroke={PAPER} stroke-width={r*.18}/><circle cx={x} cy={y} r={r*.22} fill={PAPER}/>{/each}</svg>
 {:else if face.kind==='s'&&face.n===1}
  <svg viewBox="0 0 60 80"><g transform="translate(30 40)"><ellipse cy="8" rx="13" ry="18" fill={GREEN}/><circle cy="-16" r="9" fill={GREEN}/><circle cx="3" cy="-18" r="2.2" fill={PAPER}/><path d="M8-16 17-13 8-11Z" fill={RED}/><path d="M-10 10Q-22 26-6 30M10 10Q22 26 6 30" stroke={RED} stroke-width="3" fill="none"/><path d="M-5 0Q0 12 5 0" stroke={PAPER} stroke-width="2" fill="none"/></g></svg>
 {:else if face.kind==='s'}
  <svg viewBox="0 0 60 80">{#each STICKS[face.n] as [x,y,angle=0],i}{@const h=stickHeight(face.n)}<g transform={`rotate(${angle} ${x} ${y})`}><rect x={x-4} y={y-h/2} width="8" height={h} rx="4" fill={stickColour(face.n,i)}/><path d={`M${x-4} ${y}h8`} stroke={PAPER} stroke-width="1.6"/></g>{/each}</svg>
 {:else if face.kind==='honor'}
  {#if face.text==='白'}<i class="white"></i>{:else}<b class="honor" style:color={face.text==='中'?RED:face.text==='發'?GREEN:BLUE}>{face.text}</b>{/if}
 {:else if face.kind==='flower'}<b class="flower">{face.text}</b>{/if}
</span>
<style>
 .tile{width:var(--w);height:calc(var(--w)*1.36);flex:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;margin-bottom:calc(var(--w)*.12);border-radius:calc(var(--w)*.13);background:linear-gradient(170deg,#fffef9,#f6efdc 70%,#eadfc3);box-shadow:0 calc(var(--w)*.06) 0 #d8c89f,0 calc(var(--w)*.12) 0 #2f8560,0 calc(var(--w)*.17) calc(var(--w)*.2) #0007;font-family:'DFKai-SB','BiauKai','標楷體','Kaiti TC','Noto Serif TC',serif;user-select:none}
 .back{background:linear-gradient(160deg,#4fa37e,#2f7a59);box-shadow:inset 0 0 0 calc(var(--w)*.06) #8fd0b2,0 calc(var(--w)*.12) 0 #e8dcc0,0 calc(var(--w)*.17) calc(var(--w)*.2) #0007}
 .marked{outline:3px solid #ffd166;outline-offset:1px}
 svg{width:86%;height:86%}b{line-height:1;font-weight:700}
 .man{display:flex;flex-direction:column;gap:calc(var(--w)*.04);font-size:calc(var(--w)*.5);color:#1d3557}.man b+b{color:#c1121f}
 .honor{font-size:calc(var(--w)*.78)}.flower{font-size:calc(var(--w)*.62);color:#a8480c}
 .white{width:62%;height:72%;box-sizing:border-box;border:calc(var(--w)*.07) solid #1d4e89;border-radius:calc(var(--w)*.08)}
</style>
