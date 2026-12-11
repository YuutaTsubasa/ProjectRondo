<script lang="ts">
 import InputHint from '../input/InputHint.svelte';
 import {inputStatus} from '../input/deviceInput';
 let {onClose}:{onClose:()=>void}=$props();
 const help=$derived($inputStatus.device==='gamepad'?`搖桿轉動　${$inputStatus.family==='playstation'?'L2／R2':'LT／RT'} 縮放`:$inputStatus.device==='touch'?'滑動轉動　＋／− 縮放':'滑鼠或 WASD 轉動　滾輪縮放');
</script>
<div class="telescope" role="region" aria-label="望遠鏡">
 <div class="lens" aria-hidden="true"></div>
 <p>{help}</p>
 <button onclick={onClose} aria-label="離開望遠鏡"><kbd><InputHint label="E" gameplay/></kbd>離開</button>
</div>
<style>
 .telescope{position:fixed;inset:0;pointer-events:none;color:#f1f7ff;font-family:var(--font-body)}
 .lens{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,transparent 43cqh,#0a0f1866 45.5cqh,#070a10 47cqh);animation:lens-in .45s ease-out both}
 .lens:after{content:"";position:absolute;left:50%;top:50%;width:94cqh;height:94cqh;transform:translate(-50%,-50%);border-radius:50%;box-shadow:0 0 0 .5cqh #8d7440,0 0 0 .8cqh #3a2f1a,inset 0 0 9cqh #060a1280}
 p{position:absolute;left:max(40px,3cqw);bottom:44px;margin:0;font-size:17px;letter-spacing:1px;color:#cfdcec;max-width:20cqw;line-height:1.7}
 button{position:absolute;right:max(40px,3cqw);bottom:44px;display:flex;align-items:center;gap:12px;padding:10px 18px;pointer-events:auto;border:1px solid #a6ccff66;background:#15294699;color:inherit;font:400 18px var(--font-body);letter-spacing:2px;cursor:pointer}
 button:hover{background:#244c80cc}button:focus-visible{outline:1px solid #e7f4ff;outline-offset:5px}
 kbd{font:700 17px var(--font-body);background:#f2f7ff;color:#192c51;min-width:27px;height:29px;display:grid;place-items:center;border-radius:2px}
 /* The touch controls have their own button to leave, in the same corner. */
 :global(body[data-input-device=touch]) button{display:none}
 :global(body[data-input-device=touch]) p{bottom:auto;top:32px}
 @keyframes lens-in{from{opacity:0;transform:scale(1.5)}to{opacity:1;transform:none}}
 @media(prefers-reduced-motion:reduce){.lens{animation:none}}
</style>
