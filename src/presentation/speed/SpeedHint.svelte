<script lang="ts" module>
  import type { Move } from '../../domain/speed/speedStage';
  /** Each move is explained once per visit, in whichever stage first needs it. */
  const explained = new Set<Move>();
</script>
<script lang="ts">
  import { untrack } from 'svelte';
  import { inputStatus } from '../input/deviceInput';
  import { inputHint } from '../input/hints';
  import type { SpeedStage } from '../../domain/speed/speedStage';

  let { stage, s }: { stage: SpeedStage; s: number } = $props();
  const SECONDS = 4;
  let move = $state<Move | null>(null);
  const due = $derived(stage.hints.findLast(h => s >= h.s)?.move);
  $effect(() => {
    if (!due || explained.has(due)) return;
    explained.add(due); untrack(() => { move = due; });
  });
  // Apart from the effect above, so that passing the next hint's place does not cut this one short.
  $effect(() => {
    if (!move) return;
    const timer = setTimeout(() => { move = null; }, SECONDS * 1000);
    return () => clearTimeout(timer);
  });
  const key = (name: string) => inputHint(name, $inputStatus);
  const text = $derived(move && ({
    run: `${$inputStatus.device === 'keyboard' ? '按住 W' : '左搖桿往上推'}，往前跑`,
    boost: `按住 ${key('BOOST')} 衝刺，金幣會補能量`,
    dodge: '左右換線，閃開紅色石柱',
    jump: `紅色矮牆和缺口：按 ${key('SPACE')} 跳過去`,
    slide: `藍色橫梁：按住 ${key('SLIDE')} 滑鏟`,
    smash: '守衛：衝刺或滑鏟撞開',
    homing: `跳起來，看到準星再按一次 ${key('SPACE')}，一顆接一顆`,
    rail: `滑軌：左右換軌，${key('SPACE')} 跳`,
    lock: '紅徽章柵門：打倒它前面的守衛，門就會升起',
    drop: `金徽章落閘：看準時機，按住 ${key('SLIDE')} 從底下滑過去`,
    wave: '青徽章閘門會一道接一道升起：等第一道升起時出發，一口氣衝過去',
    bell: `藍徽章鐘門：跳起來按 ${key('SPACE')} 一路敲響所有的鐘；在門前等久了，鐘也會自己響`,
  } satisfies Record<Move, string>)[move]);
</script>

{#if text}<div class="hint" role="status">{text}</div>{/if}

<style>
  .hint{position:absolute;left:50%;top:20%;transform:translateX(-50%);padding:.5em 1.6em;white-space:nowrap;color:#f4f8ff;font:700 clamp(15px,1.5cqw,26px)/1.5 var(--font-body);letter-spacing:.06em;text-shadow:0 1px 3px #051225;background:linear-gradient(90deg,#10244000,#102440c8 14%,#102440c8 86%,#10244000)}
</style>
