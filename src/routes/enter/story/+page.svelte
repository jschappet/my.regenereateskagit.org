<script lang="ts">
 import { page } from '$app/stores';
 import StoryEditor from './StoryEditor.svelte';
 import { message } from '$lib/workspace';
 import { openWorkspace } from '../workspaces';
 import { taskUrl } from '../task/tasks';

 $: workspaceId = $page.url.searchParams.get('workspace');
 $: commitId = $page.url.searchParams.get('commit');
 $: commitUrl = workspaceId && commitId
  ? `/enter/commit/?${new URLSearchParams({workspace: workspaceId, commit: commitId})}`
  : '/enter/';
 $: enterId = Number($page.url.searchParams.get('enter'));
 $: taskBack = workspaceId && Number.isSafeInteger(enterId) && enterId > 0 ? taskUrl(workspaceId, enterId) : undefined;
 $: source = loadStory(workspaceId, commitId);

 async function loadStory(workspace: string | null, id: string | null) {
  if (!workspace || !id) throw new Error('Open a saved commit to create its story.');
  const { draft, tree } = await openWorkspace(workspace);
  const commit = tree.commits?.find(item => item.id === id);
  if (!commit) throw new Error('This saved commit could not be found.');
  return { draft, tree, commit };
 }
</script>

<svelte:head><title>Draft Story · Enter Workspaces</title></svelte:head>

<main class="enter-shell">
 <header>
  <a class="text-link" href={taskBack ?? commitUrl}>{taskBack ? 'Back to Task' : workspaceId && commitId ? 'Back to Commit' : 'Enter Workspaces'}</a>
  <h1>Draft Story</h1>
 </header>
 {#await source}
  <p role="status">Loading story…</p>
 {:then result}
  {#key source}
   <StoryEditor draft={result.draft} tree={result.tree} commit={result.commit} initialMarkdown={result.commit.storyMarkdown ?? ''} origin={$page.url.origin} />
  {/key}
 {:catch error}
  <p class="alert" role="alert">{message(error)}</p>
 {/await}
</main>
