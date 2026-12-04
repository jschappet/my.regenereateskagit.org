<script lang="ts">
 import { page } from '$app/stores';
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

<svelte:head><title>Task notes · Enter Workspaces</title></svelte:head>

<main class="enter-shell task-shell">
 <a class="text-link" href="/todos/">← Todo list</a>
 {#key task}
  {#await task}
   <p role="status">Loading Enter…</p>
  {:then loaded}
   <TaskDetail task={loaded} />
  {:catch error}
   <p class="alert" role="alert">{message(error)}</p>
  {/await}
 {/key}
</main>

<style>
 .task-shell { width: min(100% - 2rem, 64rem); }
</style>
