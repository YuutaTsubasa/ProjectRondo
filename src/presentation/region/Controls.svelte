<script lang="ts">
 import {inputStatus} from '../input/deviceInput';
 import {isFaceButton,type Control} from './controls';
 /** How to play, as keycaps and pad buttons with a word each, the way games print it, not a sentence. */
 let {controls}:{controls:readonly Control[]}=$props();
</script>
{#each controls as control}<span class="gh-control">{#if control.hold}<small>按住</small>{/if}{#each control.keys as key,i}{#if i}<i class="gh-or" aria-hidden="true">/</i>{/if}<kbd class="gh-key" class:round={isFaceButton(key,$inputStatus.device)} class:word={key.length>3}>{key}</kbd>{/each}<span>{control.does}</span></span>{/each}
