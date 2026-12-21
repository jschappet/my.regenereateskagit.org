<script lang="ts">
 import { page } from '$app/stores';
 import ShareWorkSet from '$lib/ShareWorkSet.svelte';
 import { message, session } from '$lib/workspace';
 import { getVisibleEntries, initialCommitResult, openWorkspace, type WorkCommit } from '../workspaces';
 import { canDo, getBranch } from '../entry-status';
 import CommitEditor from './CommitEditor.svelte';

 $: params = $page.url.searchParams;
 $: commit = loadCommit(params);

 async function loadCommit(params: URLSearchParams) {
  const workspaceId = params.get('workspace');
  const id = params.get('commit');
  if (!workspaceId || !id) throw new Error('Choose a work set on the Do page to start a commit.');

  const { draft, tree } = await openWorkspace(workspaceId);
  const saved = tree.commits?.find(commit => commit.id === id);
  if (saved) return { draft, tree, initialCommit: saved };

  const entries = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
  const startingEnterId = Number(params.get('enter'));
  const ids = new Set(params.getAll('item').map(Number));
  const workSet = getBranch(entries, startingEnterId).filter(entry => ids.has(entry.id) && canDo(entry));
  if (!canDo(entries.find(entry => entry.id === startingEnterId)) || !workSet.length || workSet.length !== ids.size) {
   throw new Error('The work set has changed. Return to Do and choose the Enters again.');
  }

  const minutes = Number(params.get('minutes'));
  const initialCommit: WorkCommit = {
   id, startingEnterId,
   name: params.get('name')?.trim().slice(0, 160) || undefined,
   timing: {
    startDate: params.get('start') ?? '',
    endDate: params.get('end') ?? '',
    estimatedMinutes: Number.isSafeInteger(minutes) && minutes > 0 ? minutes : null
   },
   results: workSet.map(entry => initialCommitResult(entry.id)),
   savedAt: ''
  };
  return { draft, tree, initialCommit };
 }
</script>

<svelte:head><title>Commit · Idea Trees</title></svelte:head>

<div class="enter-shell">
 {#key commit}
  {#await commit}
   <p role="status">Loading commit…</p>
  {:then result}
   {#if result.initialCommit.savedAt && $session.profile?.roles.includes('admin') && $session.profile.user?.id === result.draft.submitted_by}
    <ShareWorkSet draft={result.draft} workSet={result.initialCommit.id}/>
   {/if}
   <CommitEditor draft={result.draft} tree={result.tree} initialCommit={result.initialCommit} />
  {:catch error}
   <h1>Commit</h1>
   <p class="alert" role="alert">{message(error)}</p>
   {#if params.has('workspace') && params.has('enter')}
    <a class="text-link" href={`/enter/do/?${new URLSearchParams({workspace: params.get('workspace')!, enter: params.get('enter')!})}`}>Back to Do</a>
   {:else}
    <a class="text-link" href="/enter/">Idea Trees</a>
   {/if}
  {/await}
 {/key}
</div>
