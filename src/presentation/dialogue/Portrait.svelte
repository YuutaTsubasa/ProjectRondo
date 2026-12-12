<script lang="ts">
  import { resolvePortrait } from './portraitLibrary';

  let { portrait }: { portrait: string } = $props();

  let src = $derived(resolvePortrait(portrait));
</script>

<!--
  Full-body 立繪 standing from the floor at the left, behind the dialogue box, over the 3D scene. A still render of
  the knight this journey plays as. Decorative: the speaker's name is in the dialogue box.
-->
<img class="portrait" {src} alt="" draggable="false" />

<style>
  .portrait {
    position: absolute;
    bottom: 0;
    left: 2cqw;
    height: 92cqh;
    width: auto;
    max-width: none;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
    filter: drop-shadow(0 6px 26px rgba(0, 0, 0, 0.45));
  }
</style>
