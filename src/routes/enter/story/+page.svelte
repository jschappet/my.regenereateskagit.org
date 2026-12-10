<script lang="ts">
 import { page } from '$app/stores';
 import StoryEditor from './StoryEditor.svelte';
 import { message } from '$lib/workspace';
 import { getVisibleEntries, openWorkspace, workspaceUrl } from '../workspaces';
 import { taskUrl } from '../task/tasks';

 $: workspaceId = $page.url.searchParams.get('workspace');
 $: commitId = $page.url.searchParams.get('commit');
 $: enterId = Number($page.url.searchParams.get('enter'));
 $: source = loadStory(workspaceId, commitId, enterId);

 async function loadStory(workspace: string | null, id: string | null, requestedEnterId: number) {
  if (!workspace || !id) throw new Error('Open a saved commit to create its story.');
  const { draft, tree } = await openWorkspace(workspace);
  const commit = tree.commits?.find(item => item.id === id);
  if (!commit) throw new Error('This saved commit could not be found.');
  const visible = new Set(getVisibleEntries(tree.entries, new Set(tree.trashedIds)).map(entry => entry.id));
  const taskId = [requestedEnterId, commit.startingEnterId, ...commit.results.map(result => result.entryId)]
   .find(enter => visible.has(enter));
  return { draft, tree, commit, taskBack: taskId === undefined ? undefined : taskUrl(workspace, taskId) };
 }
</script>

<svelte:head><title>Draft Story · Enter Workspaces</title></svelte:head>

<div class="enter-shell">
 {#await source}
  <h1>Draft Story</h1>
  <p role="status">Loading story…</p>
 {:then result}
  <a class="text-link" href={result.taskBack ?? workspaceUrl(result.draft.revision.document_id)}>{result.taskBack ? 'Back to Task' : 'Back to Enter Workspace'}</a>
  <h1>Draft Story</h1>
  {#key source}
   <StoryEditor draft={result.draft} tree={result.tree} commit={result.commit} initialMarkdown={result.commit.storyMarkdown ?? ''} origin={$page.url.origin} />
  {/key}
 {:catch error}
  <a class="text-link" href={workspaceId ? workspaceUrl(workspaceId) : '/enter/'}>Back to Enter Workspaces</a>
  <h1>Draft Story</h1>
  <p class="alert" role="alert">{message(error)}</p>
 {/await}
</div>
