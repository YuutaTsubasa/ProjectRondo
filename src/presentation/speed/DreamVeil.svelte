<script lang="ts">
 /**
  * The veil between the pier and a dream of the white city: rose and lilac haze with the city's outline floating in
  * it. `in` covers the screen while the dream loads; `out` lifts off it once the stage is up.
  */
 let {direction='in',message}:{direction?:'in'|'out';message?:string}=$props();
</script>
<div class="dream-veil" class:out={direction==='out'} aria-hidden={direction==='out'} role={direction==='in'?'status':undefined} aria-label={direction==='in'?message:undefined}>
 <div class="haze"></div>
 <svg class="city" viewBox="0 0 400 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <path d="M0 120V96h18v-8h14v12h10V84l8-10 8 10v16h16V90h12v-6h10v18h12V70h6V58l5-9 5 9v12h6v32h14V88h10v-8l7-7 7 7v8h10v14h12V78h8v-6h10v6h8v24h14V92h10v-10h14v20h12V86l8-8 8 8v16h18V94h14v8h12V90h10v12h16V96h14v24z"/>
 </svg>
 <div class="ring"></div>
 {#if message}<p>{message}</p>{/if}
</div>
<style>
 .dream-veil{position:fixed;inset:0;z-index:20;overflow:hidden;pointer-events:auto;background:#f6ecf4;animation:veil-in .9s ease both}
 .dream-veil.out{pointer-events:none;animation:veil-out 1.4s ease .15s both}
 .haze{position:absolute;inset:-20%;background:radial-gradient(ellipse at 50% 70%,#fffaf6 0 18%,transparent 46%),radial-gradient(ellipse at 20% 30%,#f2c9de 0,transparent 42%),radial-gradient(ellipse at 80% 25%,#d9c8f2 0,transparent 45%),linear-gradient(180deg,#e6d3ef,#f7e7ef 55%,#fbf3ee);animation:drift 9s ease-in-out infinite alternate}
 .city{position:absolute;left:8%;right:8%;bottom:30%;width:84%;fill:#fff;opacity:.55;filter:blur(1.5px);animation:rise 2.4s ease-out both}
 .ring{position:absolute;left:50%;top:58%;width:min(34vw,34vh);aspect-ratio:1;translate:-50% -50%;border-radius:50%;border:3px solid #fffdf8;box-shadow:0 0 28px 8px #ffe9c7,inset 0 0 22px 4px #ffeacc;opacity:.85;animation:pulse 2.2s ease-in-out infinite}
 .out .ring{animation:open 1.4s ease-in .15s both}
 p{position:absolute;left:0;right:0;bottom:14%;margin:0;text-align:center;color:#7b5a86;font:15px/1.8 Georgia,var(--font-body),serif;letter-spacing:.32em;animation:veil-in 1.2s ease .3s both}
 @keyframes veil-in{from{opacity:0}to{opacity:1}}
 @keyframes veil-out{from{opacity:1}to{opacity:0}}
 @keyframes drift{from{transform:translate(-2%,1%) scale(1)}to{transform:translate(2%,-1%) scale(1.06)}}
 @keyframes rise{from{transform:translateY(18%);opacity:0}to{transform:none;opacity:.55}}
 @keyframes pulse{50%{scale:1.06;opacity:1}}
 @keyframes open{to{scale:5;opacity:0}}
 @media(prefers-reduced-motion:reduce){.dream-veil,.haze,.city,.ring,p{animation:none}.dream-veil.out{display:none}}
</style>
