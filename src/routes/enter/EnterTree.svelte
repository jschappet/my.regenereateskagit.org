<script lang="ts">
 import EnterNotesPreview from './EnterNotesPreview.svelte';
 import EnterStatusBadge from './EnterStatusBadge.svelte';
 import type { Entry } from './sample-tree';
 import type { Snippet } from 'svelte';

 export let entries: Entry[];
 export let taskLink: (id: number) => string | undefined = () => undefined;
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
      {#if entry.status !== 'In Progress' || entry.parentId === null}
       <EnterStatusBadge status={entry.status} href={taskLink(entry.id)} linkLabel="In Progress: open task page" />
      {/if}
      {#if openEditor}
       <button type="button" class="icon-button" aria-label={`Edit ${entry.interest.trim() || 'Enter'}`} on:click={() => openEditor?.(entry.id)}>✎</button>
      {/if}
     </div>
     <EnterNotesPreview notes={entry.notes} />
    {/if}
    <svelte:self {entries} {activeId} {taskLink} {select} {openEditor} {editEntry} parentId={entry.id} />
   </li>
  {/each}
 </ul>
{/if}
