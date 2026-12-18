<script lang="ts">
 import { onMount } from 'svelte';
 import type { Draft } from '$lib/types';
 import { message } from '$lib/workspace';
 import NewWorkspaceDialog from './NewWorkspaceDialog.svelte';
 import { currentWorkSets } from './entry-status';
 import { storyUrl, taskUrl } from './task/tasks';
 import { getVisibleEntries, hasStoryDraft, listWorkspaces, readWorkspaceTree, workSetName, workspaceUrl } from './workspaces';

 let newWorkspaceDialog: NewWorkspaceDialog;
 let workspaces: Draft[] = [];
 let loading = true;
 let listError = '';

 $: activeWorkSets = workspaces.flatMap(activeSets);

 function activeSets(draft: Draft) {
  try {
   const tree = readWorkspaceTree(draft);
   const visible = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
   const current = currentWorkSets(tree.commits);
   const counts = new Map<string, number>();
   for (const entry of visible) {
    const commitId = current.get(entry.id);
    if (commitId && entry.status === 'In Progress') counts.set(commitId, (counts.get(commitId) ?? 0) + 1);
   }
   const workspaceId = draft.revision.document_id;
   return (tree.commits ?? []).slice().reverse().flatMap(commit => {
    const count = counts.get(commit.id);
    if (!count) return [];
    const startingEnter = visible.find(entry => entry.id === commit.startingEnterId);
    const taskEntry = startingEnter ?? visible.find(entry => current.get(entry.id) === commit.id && entry.status === 'In Progress');
    if (!taskEntry) return [];
    return [{
     key: workspaceId + ':' + commit.id,
     name: workSetName(commit, startingEnter?.interest),
     count,
     workspaceTitle: draft.title,
     href: taskUrl(workspaceId, taskEntry.id),
     storyHref: hasStoryDraft(commit) ? storyUrl(workspaceId, commit.id) : undefined
    }];
   });
  } catch {
   return [];
  }
 }

 async function load() {
  loading = true;
  listError = '';
  try {
   workspaces = await listWorkspaces();
  } catch (error) {
   listError = message(error);
  } finally {
   loading = false;
  }
 }
 onMount(() => { void load(); });

</script>

<svelte:head><title>Idea Trees</title></svelte:head>

<div class="enter-shell">
 <h1 class="page-heading">Idea Trees</h1>
 <div class="workspace-actions">
  <button type="button" class="button primary" aria-haspopup="dialog" on:click={() => newWorkspaceDialog.open()}>New Workspace</button>
 </div>

 {#if !loading && !listError}
  <section class="panel active-work-sets" aria-labelledby="active-work-sets-heading">
   <h2 id="active-work-sets-heading">Active Work Sets</h2>
   {#if activeWorkSets.length}
    <ul>
     {#each activeWorkSets as workSet (workSet.key)}
      <li class="row wrap between">
       <div>
        <a class="text-link" href={workSet.href}>{workSet.name}</a>
        <div class="fine">{workSet.workspaceTitle} · {workSet.count} {workSet.count === 1 ? 'task' : 'tasks'} in progress</div>
       </div>
       {#if workSet.storyHref}
        <a class="text-link" href={workSet.storyHref} aria-label={`Open story draft for ${workSet.name}`}>Story draft</a>
       {/if}
      </li>
     {/each}
    </ul>
   {:else}
    <p class="fine">No active work sets.</p>
   {/if}
  </section>
 {/if}

 <section aria-labelledby="idea-trees-heading">
  <h2 id="idea-trees-heading">Idea Trees</h2>
  {#if loading}
   <p role="status">Loading Idea Trees…</p>
  {:else if listError}
   <p class="alert" role="alert">{listError}</p>
   <button type="button" class="button" on:click={load}>Try again</button>
  {:else if workspaces.length}
   <ul>
    {#each workspaces as draft (draft.revision.document_id)}
     <li class="row between wrap">
      <a class="text-link" href={workspaceUrl(draft.revision.document_id)}>{draft.title}</a>
      <small>Saved {new Date(draft.revision.saved_at).toLocaleString()}</small>
     </li>
    {/each}
   </ul>
  {:else}
   <p>No Idea Trees yet.</p>
  {/if}
 </section>
 <NewWorkspaceDialog bind:this={newWorkspaceDialog} />
</div>

<style>
 .page-heading {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
 }
 .workspace-actions { display: flex; justify-content: flex-end; margin-bottom: 1rem; }
 .active-work-sets h2 { margin: 0; }
 .active-work-sets ul { margin: 0; }
 .active-work-sets li:last-child { border-bottom: 0; }
 ul { padding: 0; }
 li { padding: .75rem 0; border-bottom: 1px solid var(--line); }
</style>
