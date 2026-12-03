<script lang="ts">
 import EnterStatusBadge from './EnterStatusBadge.svelte';
 import type { Entry } from './sample-tree';
 import type { Snippet } from 'svelte';

 export let entries: Entry[];
 export let committedWork: Snippet<[number]> | undefined = undefined;
 export let activeId: number;
 export let select: (id: number) => void;
 export let editEntry: Snippet | undefined = undefined;
 export let parentId: number | null = null;

 $: children = entries.filter(entry => entry.parentId === parentId);
</script>

{#if children.length}
 <ul class="enter-tree">
  {#each children as entry (entry.id)}
   <li>
    {#if editEntry && activeId === entry.id}
     {@render editEntry()}
    {:else}
     <div class="enter-tree-title">
      <button type="button" class="text-button" aria-current={activeId === entry.id ? 'true' : undefined} on:click={() => select(entry.id)}>
       {entry.interest.trim() || 'Untitled Enter'}
       <EnterStatusBadge status={entry.status} />
      </button>
     </div>
    {/if}
    {@render committedWork?.(entry.id)}
    <svelte:self {entries} {activeId} {committedWork} {select} {editEntry} parentId={entry.id} />
   </li>
  {/each}
 </ul>
{/if}
