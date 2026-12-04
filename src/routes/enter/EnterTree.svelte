<script lang="ts">
 import EnterNotesPreview from './EnterNotesPreview.svelte';
 import EnterStatusBadge from './EnterStatusBadge.svelte';
 import type { Entry } from './sample-tree';
 import type { Snippet } from 'svelte';

 export let entries: Entry[];
 export let committedWork: Snippet<[number]> | undefined = undefined;
 export let workSetLink: (id: number) => string | undefined = () => undefined;
 export let activeId: number;
 export let select: (id: number) => void;
 export let openEditor: ((id: number) => void) | undefined = undefined;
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
      </button>
      <EnterStatusBadge status={entry.status} href={workSetLink(entry.id)} />
      {#if openEditor}
       <button type="button" class="icon-button" aria-label={`Edit ${entry.interest.trim() || 'Enter'}`} on:click={() => openEditor?.(entry.id)}>✎</button>
      {/if}
     </div>
     <EnterNotesPreview notes={entry.notes} />
    {/if}
    {@render committedWork?.(entry.id)}
    <svelte:self {entries} {activeId} {committedWork} {workSetLink} {select} {openEditor} {editEntry} parentId={entry.id} />
   </li>
  {/each}
 </ul>
{/if}
