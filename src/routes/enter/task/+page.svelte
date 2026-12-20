<script lang="ts">
 import { page } from '$app/stores';
 import Instructions from '$lib/Instructions.svelte';
 import {myWorkSet} from '$lib/onboarding';
 import { message } from '$lib/workspace';
 import TaskDetail from './TaskDetail.svelte';
 import { loadTask } from './tasks';

 $: workspaceId = $page.url.searchParams.get('workspace');
 $: entryId = Number($page.url.searchParams.get('enter'));
 $: task = open(workspaceId, entryId);

 async function open(id: string | null, enter: number) {
  if (!id || !Number.isSafeInteger(enter) || enter < 1) throw new Error('Choose an Enter from the Todo list.');
  return loadTask(id, enter);
 }
</script>

<svelte:head><title>Task notes · Idea Trees</title></svelte:head>

<div class="enter-shell task-shell">
 <a class="text-link" href="/todos/">← Todo list</a>
 {#key task}
  {#await task}
   <p role="status">Loading Enter…</p>
  {:then loaded}
   {#if loaded.draft.meta?.onboarding}
    {#await myWorkSet()}
     <p role="status">Loading original instructions…</p>
    {:then mine}
     {#if mine?.document === loaded.draft.revision.document_id}<Instructions source={mine.source}/>{/if}
    {:catch error}
     <p class="alert" role="alert">{message(error)}</p>
    {/await}
   {/if}
   <TaskDetail task={loaded} />
  {:catch error}
   <p class="alert" role="alert">{message(error)}</p>
  {/await}
 {/key}
</div>

<style>
 .task-shell { width: min(100%, 64rem); }
</style>
