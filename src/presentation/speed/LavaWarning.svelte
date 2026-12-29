<script lang="ts">
  /** How far back the lava is, in metres: a gauge, since it comes on behind the camera, and a glow round the screen as it nears. */
  let { distance, lead }: { distance: number; lead: number } = $props();
  const left = $derived(Math.max(0, Math.min(1, distance / lead))), near = $derived(Math.max(0, Math.min(1, (30 - distance) / 26)));
</script>

<div class="glow" style:opacity={near * .85} aria-hidden="true"></div>
<div class="lava" class:close={distance < 18}>
  <span>熔岩</span>
  <i aria-hidden="true"><b style:transform={`scaleX(${left})`}></b></i>
  <strong>{Math.round(distance)}<small>m</small></strong>
</div>

<style>
  .glow{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,transparent 52%,#ff5a1e80 86%,#ff3a10d0)}
  .lava{position:absolute;left:50%;top:15%;transform:translateX(-50%);display:flex;align-items:center;gap:.8em;padding:.4em 1.4em;white-space:nowrap;color:#fff6ec;font:700 clamp(14px,1.35cqw,24px)/1.4 var(--font-body);letter-spacing:.08em;text-shadow:0 1px 3px #250a05;background:linear-gradient(90deg,transparent,#3a0f08c8 14%,#3a0f08c8 86%,transparent)}
  i{position:relative;width:clamp(110px,13cqw,240px);height:.5em;transform:skewX(-20deg);background:#fff3e026;overflow:hidden}
  b{position:absolute;inset:0;transform-origin:left;background:linear-gradient(90deg,#ff4a1c,#ffc25a)}
  strong{min-width:3.2em;text-align:right;font-variant-numeric:tabular-nums}
  small{margin-left:.2em;font-size:.7em}
  .close strong,.close span{color:#ffb08a}
</style>
