<script lang="ts">
 import type {Source} from './onboarding';
 export let source: Source;
</script>

<aside class="panel" aria-label="Original Work Set instructions">
 <span class="eyebrow">Original instructions · Read only</span>
 <h2>{source.title}</h2>
 {#each source.instructions as instruction}<p>{instruction}</p>{/each}
 <small>Revision {source.revision}</small>
</aside>

<style>
 aside { margin: 1rem 0; overflow-wrap: anywhere; }
 h2 { font-size: 1.25rem; }
 p { white-space: pre-wrap; }
</style>
