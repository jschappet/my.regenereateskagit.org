<script lang="ts">
 import { onMount } from 'svelte';
 import { message } from '$lib/workspace';
 import type { Entry } from '../sample-tree';
 import TaskMarkdown from './TaskMarkdown.svelte';
 import { openTaskNote, type TaskNote } from './task-notes';
 import { enterName, type Task } from './tasks';

 export let task: Task;
 export let entry: Entry;
 export let eager = false;

 let note: Promise<TaskNote> | undefined;
 function load() {
  note = openTaskNote({ draft: task.draft, entry });
 }
 onMount(() => { if (eager) load(); });
</script>

{#snippet editor()}
 {#if note}
  {#await note}
   <p role="status">Loading private note…</p>
  {:then loaded}
   <TaskMarkdown label={eager ? 'Private notes' : `Private notes for ${enterName(entry)}`} initial={loaded.initial} persist={loaded.save} />
  {:catch cause}
   <p class="alert" role="alert">{message(cause)}</p>
   <button type="button" class="button" on:click={load}>Try again</button>
  {/await}
 {/if}
{/snippet}

{#if eager}
 {@render editor()}
{:else}
 <details on:toggle={event => { if (event.currentTarget.open && !note) load(); }}>
  <summary>Notes</summary>
  {@render editor()}
 </details>
{/if}

<style>
 details { margin-top: .5rem; }
 summary { cursor: pointer; }
</style>
