<script lang="ts">
 import { goto } from '$app/navigation';
 import { onMount } from 'svelte';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import { getVisibleEntries, initialCommitResult, saveWorkspace, withWorkCommit, type WorkspaceTree } from '../workspaces';
 import { canDo, currentWorkSets, getBranch, getDoEntries } from '../entry-status';
 import { taskUrl } from '../task/tasks';
 import WorkSet from './WorkSet.svelte';
 import HaradaChart from '../HaradaChart.svelte';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let selectedId: number;
 export let initialName = '';

 let commitError = '';
 let view: 'tree' | 'harada' = 'tree';
 let committing = false;
 let committed = false;
 let name = initialName;
 let nameInput: HTMLInputElement | undefined;
 let startDate = '';
 let endDate = '';
 let estimatedMinutes: number | undefined;
 let checkedIds = new Set(getWorkBranch(tree, selectedId).filter(canDo).map(entry => entry.id));

 $: entries = getWorkBranch(tree, selectedId);
 $: selected = entries.find(entry => entry.id === selectedId);
 $: currentSets = currentWorkSets(tree.commits);
 $: displayEntries = getDoEntries(entries);
 $: canCommit = canDo(selected) && entries.some(entry => checkedIds.has(entry.id) && canDo(entry)) && !!name.trim();

 onMount(() => {
  nameInput?.focus();
 });

 function getWorkBranch(workspace: WorkspaceTree, id: number) {
  return getBranch(getVisibleEntries(workspace.entries, new Set(workspace.trashedIds)), id);
 }

 function toggleBranch(id: number, checked: boolean) {
  const next = new Set(checkedIds);
  for (const entry of getBranch(entries, id)) {
   if (checked && canDo(entry)) next.add(entry.id);
   else next.delete(entry.id);
  }
  checkedIds = next;
 }

 async function commitWorkSet() {
  if ((!canCommit && !committed) || committing) return;
  committing = true;
  commitError = '';
  try {
   const workspaceId = draft.revision.document_id;
   if (!committed) {
    const updated = withWorkCommit(tree, {
     id: crypto.randomUUID(),
     startingEnterId: selectedId,
     name: name.trim().slice(0, 160),
     timing: { startDate, endDate, estimatedMinutes: estimatedMinutes ?? null },
     results: entries.filter(entry => checkedIds.has(entry.id) && canDo(entry)).map(entry => initialCommitResult(entry.id)),
     savedAt: new Date().toISOString()
    });
    draft = await saveWorkspace(draft.title, updated, draft, workspaceId);
    tree = updated;
    committed = true;
   }
   await goto(taskUrl(workspaceId, selectedId));
  } catch (cause) {
   commitError = cause instanceof ApiError && cause.status === 409
    ? 'A newer workspace version was saved elsewhere. Your selection is still here.'
    : message(cause);
  } finally {
   committing = false;
  }
 }
</script>

<div class="do-actions">
 <button class="button primary" type="submit" form="do-timing" disabled={!canCommit && !committed || committing}>{committing ? 'Saving…' : committed ? 'Open Task' : 'Commit'}</button>
</div>
{#if commitError}<p class="alert" role="alert">{commitError}</p>{/if}
{#if selected && canDo(selected)}
 <p>{draft.title} · Starting Enter <strong>{selected.interest.trim() || 'Untitled Enter'}</strong></p>
 <fieldset class="panel">
  <legend>Choose your work set</legend>
  <label>Work set name
   <input form="do-timing" bind:this={nameInput} bind:value={name} required maxlength="160" placeholder="e.g. Prepare the garden for winter" />
  </label>
  <div class="row wrap" role="group" aria-label="Work Set selection view">
   <button type="button" class="button compact" class:primary={view==='tree'} aria-pressed={view==='tree'} on:click={() => view='tree'}>Tree</button>
   <button type="button" class="button compact" class:primary={view==='harada'} aria-pressed={view==='harada'} on:click={() => view='harada'}>Harada chart</button>
  </div>
  {#if view==='harada'}
   <HaradaChart {entries} rootId={selectedId} {checkedIds} toggleEntry={toggleBranch} />
  {:else}
  <WorkSet entries={displayEntries} workspaceId={draft.revision.document_id} {currentSets} parentId={selected.parentId} {selectedId} {checkedIds} {toggleBranch} />
  {/if}
 </fieldset>
{:else}
 <p role="status">Choose an eligible starting Enter in the workspace to continue.</p>
{/if}
<form id="do-timing" on:submit|preventDefault={commitWorkSet}>
 <fieldset class="panel">
  <legend>Work set timing</legend>
  <div class="timing">
   <label>Start date <input type="date" bind:value={startDate} max={endDate || undefined} /></label>
   <label>End date <input type="date" bind:value={endDate} min={startDate || undefined} /></label>
   <label>Estimated time (minutes) <input type="number" min="1" step="1" bind:value={estimatedMinutes} /></label>
  </div>
 </fieldset>
</form>

<style>
 .do-actions { display: flex; justify-content: flex-end; margin: .5rem 0 1rem; }
 fieldset { margin-bottom: 1rem; }
 .timing { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem; }
 .timing label { margin: 0; }
 legend { font-weight: 700; }
</style>
