<script module lang="ts">
 /** Line icons for the touch buttons. Drawn, not emoji: an emoji is another picture on every phone. */
 const PATHS={
  sword:'M19 5 9 15M19 5h-4L7.5 12.500M19 5v4l-7.500 7.500M6 13l5 5M8 16l-4 4',
  ball:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M4.500 9.500c5 0 9 3.500 9.500 10M19.500 14.500c-4-1-7-4.500-7-10.500',
  throw:'M15 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8M8.500 11 4 15.500M11 14.500 6.500 19M7 7.500 4 10',
  crouch:'M6 5l6 6 6-6M6 12l6 6 6-6',
  brake:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M8.500 12h7',
  jump:'M6 19l6-6 6 6M6 12l6-6 6 6',
  rod:'M4 20 17 5c2 1 3 3 3 6v4M20 15a2 2 0 1 1-3 1.700M7.500 16l2 2',
 } as const;
 export type TouchIconName=keyof typeof PATHS;
 /** The icon for a game's button, by the word on it (setGameButtons). */
 const BY_LABEL:Record<string,TouchIconName>={揮劍:'sword',擊球:'ball',丟雪球:'throw',蹲下:'crouch',煞車:'brake',跳:'jump'};
 export const iconFor=(label:string,otherwise:TouchIconName):TouchIconName=>BY_LABEL[label]??otherwise;
</script>
<script lang="ts">
 let {name}:{name:TouchIconName}=$props();
</script>
<svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]}/></svg>
<style>
 svg{display:block;width:32px;height:32px;margin:0 auto;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 2px #071b36)}
</style>
