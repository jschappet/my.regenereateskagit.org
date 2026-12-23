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

<svelte:head><title>Draft Story · Idea Trees</title></svelte:head>

<div class="enter-shell">
 {#await source}
  <p role="status">Loading story…</p>
 {:then result}
  {@const from = $page.url.searchParams.get('from')}
  {@const work = 'work-'+result.draft.revision.document_id+'-'+result.commit.id}
  {@const back = from === 'workset' ? '/todos/?work='+encodeURIComponent(work) : from === 'todos' ? '/todos/#'+work : result.taskBack ?? workspaceUrl(result.draft.revision.document_id)}
  <a class="text-link" href={back}>← Back to {from === 'workset' ? 'Work Set' : from === 'todos' ? 'Todo List' : result.taskBack ? 'Task' : 'Idea Tree'}</a>
  {#key source}
   <StoryEditor {back} draft={result.draft} tree={result.tree} commit={result.commit} origin={$page.url.origin} />
  {/key}
 {:catch error}
  <a class="text-link" href={workspaceId ? workspaceUrl(workspaceId) : '/enter/'}>Back to Idea Trees</a>
  <p class="alert" role="alert">{message(error)}</p>
 {/await}
</div>
