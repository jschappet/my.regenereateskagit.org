<script lang="ts">
 import { tick } from 'svelte';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import { getVisibleEntries, hasStoryDraft, saveWorkspace, withWorkCommit, workspaceUrl, workSetName, type CommitResult, type WorkCommit, type WorkspaceTree } from '../workspaces';
 import { useAutosave } from '../autosave';
 import { canComplete, incompleteDescendants } from '../entry-status';
 import {storyUrl} from '../task/tasks';
 import CommitPhoto from './CommitPhoto.svelte';
 import HaradaChart from '../HaradaChart.svelte';
 import {haradaWorkEntries} from '../harada';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let initialCommit: WorkCommit;

 const workspaceId = draft.revision.document_id;
 const doParams = new URLSearchParams({ workspace: workspaceId, enter: String(initialCommit.startingEnterId) });
 if (initialCommit.name) doParams.set('name', initialCommit.name);
 const doUrl = `/enter/do/?${doParams}`;
 let commit = structuredClone(initialCommit);
 let savedCommit = initialCommit.savedAt ? initialCommit : undefined;
 let savedSnapshot = initialCommit.savedAt ? JSON.stringify(initialCommit) : '';
 let saving = false;
 let view: 'list' | 'harada' = 'list';
 let committing = false;
 let uploads = 0;
 let error = '';
 let dialog: HTMLDialogElement;
 let pending: CommitResult | null = null;

 $: names = new Map(tree.entries.map(entry => [entry.id, entry.interest.trim() || 'Untitled Enter']));
 $: startingResult = commit.results.find(result => result.entryId === commit.startingEnterId);
 $: projectedEntries = withWorkCommit(tree, commit).entries;
 $: visibleProjectedEntries = getVisibleEntries(projectedEntries, new Set(tree.trashedIds));
 $: blockers = pending ? incompleteDescendants(visibleProjectedEntries, pending.entryId) : [];
 $: canMarkDone = !!pending && (pending.status === 'done' || canComplete(visibleProjectedEntries, pending.entryId));
 $: taskResults = commit.results.filter(result => result.entryId !== commit.startingEnterId);
 $: chartIds = new Set(commit.results.map(result=>result.entryId));
 $: chartEntries = haradaWorkEntries(visibleProjectedEntries,commit.startingEnterId,chartIds);
 function openChartDetails(id:number) {
  const result=commit.results.find(item=>item.entryId===id);
  if(result && !saving) openDetails(result);
 }

 $: snapshot = JSON.stringify(commit);
 $: dirty = snapshot !== savedSnapshot;
 const autosave = useAutosave(() => !!(savedCommit || committing) && snapshot !== savedSnapshot, save);
 $: autosave.schedule(!!savedCommit && dirty, !!error);

 async function commitWorkSet() {
  committing = true;
  try {
   await autosave.flush();
  } finally {
   committing = false;
  }
 }

 function trackUpload(active: boolean) {
  uploads += active ? 1 : -1;
 }

 function openDetails(result: CommitResult) {
  pending = { ...result };
  dialog.showModal();
 }

 function applyDetails(event: SubmitEvent) {
  const status = (event.submitter as HTMLButtonElement | null)?.value;
  if (!pending || uploads || (status !== 'done' && status !== 'postponed')) return;
  if (status === 'done' && !canMarkDone) return;
  const updated: CommitResult = { ...pending, status };
  if (status !== pending.status) delete updated.excludedDescendants;
  commit = {
   ...commit,
   results: commit.results.map(result => result.entryId === updated.entryId ? updated : result)
  };
  dialog.close();
 }

 async function save() {
  const submitted = snapshot;
  const updated: WorkCommit = {
   ...commit,
   savedAt: new Date().toISOString(),
   results: commit.results.map(result => ({ ...result, actualMinutes: result.actualMinutes ?? null }))
  };
  const nextTree = withWorkCommit(tree, updated);
  saving = true;
  error = '';
  try {
   draft = await saveWorkspace(draft.title, nextTree, draft, workspaceId);
   tree = nextTree;
   commit = snapshot === submitted ? updated : { ...commit, savedAt: updated.savedAt };
   savedCommit = updated;
   savedSnapshot = JSON.stringify(updated);
   await tick();
   return true;
  } catch (cause) {
   error = cause instanceof ApiError && cause.status === 409
    ? 'A newer workspace version was saved elsewhere. Your commit edits are still here.'
    : message(cause);
   return false;
  } finally {
   saving = false;
  }
 }
</script>

<header>
 <div class="row wrap">
  <a class="text-link" href={doUrl}>Back to Do</a>
  <a class="text-link" href={workspaceUrl(workspaceId)}>Idea Tree</a>
 </div>
 <h1>Commit</h1>
 <div class="row wrap between commit-actions">
  <p class="fine" role="status">{saving ? 'Saving…' : error ? 'Changes could not be saved' : !savedCommit ? 'Ready to commit' : dirty ? 'Saving soon…' : 'Saved'}</p>
  <div class="row wrap">
   {#if !dirty}
    <a class="button" href={storyUrl(workspaceId,commit.id)}>{hasStoryDraft(commit) ? 'Open story' : 'Create a story'}</a>
   {/if}
   {#if !savedCommit}
    <button class="button primary" type="button" on:click={commitWorkSet} disabled={saving || uploads > 0}>Commit work set</button>
   {:else if error}
    <button class="button" type="button" on:click={() => autosave.flush()}>Retry save</button>
   {/if}
  </div>
 </div>
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
 <p><strong>{workSetName(commit, names.get(commit.startingEnterId))}</strong> · {draft.title}</p>
</header>

{#snippet item(result: CommitResult)}
 <button class="commit-item" type="button" aria-haspopup="dialog" disabled={saving} on:click={() => openDetails(result)}>
  <span>{names.get(result.entryId) ?? 'Untitled Enter'}</span>
  {#if result.status === 'done'}
   <span class="done"><span aria-hidden="true">✓</span> Done</span>
  {:else if result.status === 'postponed'}
   <span>Postponed</span>
  {:else}
   <span class="fine">Complete</span>
  {/if}
 </button>
{/snippet}

<div class="row wrap" role="group" aria-label="Committed Work Set view">
 <button type="button" class="button compact" class:primary={view==='list'} aria-pressed={view==='list'} on:click={() => view='list'}>Tasks</button>
 <button type="button" class="button compact" class:primary={view==='harada'} aria-pressed={view==='harada'} on:click={() => view='harada'} disabled={!chartEntries.some(entry=>entry.id===commit.startingEnterId)}>Harada chart</button>
</div>
{#if view==='harada'}
 <HaradaChart entries={chartEntries} rootId={commit.startingEnterId} includedIds={chartIds} openEntry={openChartDetails} openLabel="Open task details" />
{:else}
{#if startingResult}
 <section class="panel work-set-summary" aria-labelledby="work-set-heading">
  <h2 id="work-set-heading">Work set summary</h2>
  <p class="fine">Record the overall time, date, and photos on this item.</p>
  {@render item(startingResult)}
 </section>
{/if}

{#if taskResults.length}
 <section class="panel" aria-labelledby="task-heading">
  <h2 id="task-heading">{startingResult ? 'Tasks' : 'Work set tasks'}</h2>
  {#if startingResult}<p class="fine">Add details to individual tasks as needed.</p>{/if}
  <ul class="task-list">
   {#each taskResults as result (result.entryId)}
    <li>{@render item(result)}</li>
   {/each}
  </ul>
 </section>
{/if}
{/if}

<dialog class="modal" bind:this={dialog} aria-labelledby="completion-heading"
 on:cancel={(event) => { if (uploads) event.preventDefault(); }} on:close={() => { pending = null; }}>
 {#if pending}
  <form on:submit|preventDefault={applyDetails}>
   <h2 id="completion-heading">{names.get(pending.entryId) ?? 'Untitled Enter'}</h2>
   <div class="task-details">
    <label>Notes (optional) <textarea rows="2" bind:value={pending.notes}></textarea></label>
    <div class="field-grid">
     <label>Time taken (minutes, optional) <input type="number" min="0" step="1" bind:value={pending.actualMinutes} /></label>
     <label>Date completed (optional) <input type="date" bind:value={pending.completedOn} /></label>
    </div>
    <div class="field-grid">
     <CommitPhoto label="Before photo (optional)" bind:url={pending.beforePhoto} onUploadChange={trackUpload} />
     <CommitPhoto label="After photo (optional)" bind:url={pending.afterPhoto} onUploadChange={trackUpload} />
    </div>
   </div>
   <p class="fine">Anyone with a photo link may be able to view it.</p>
   {#if !canMarkDone && blockers.length}
    <p class="fine">Complete these subtasks before marking this Enter done.</p>
    <ul class="fine">
     {#each blockers as task (task.id)}
      <li>{task.interest.trim() || 'Untitled Enter'}</li>
     {/each}
    </ul>
   {/if}
   <div class="row wrap">
    <button type="submit" class="button primary" value="done" disabled={uploads > 0 || !canMarkDone}>Mark Done</button>
    <button type="submit" class="button" value="postponed" disabled={uploads > 0}>Postpone</button>
    <button type="button" class="button" disabled={uploads > 0} on:click={() => dialog.close()}>Cancel</button>
   </div>
  </form>
 {/if}
</dialog>

<style>
 h1, h2 { margin: 0; }
 .commit-actions { margin: .5rem 0 1rem; }
 .commit-actions > p { margin: 0; }
 .work-set-summary { margin-bottom: 1rem; }
 .task-list { list-style: none; margin: 0; padding: 0; }
 .task-list li + li { margin-top: .4rem; }
 .commit-item {
  display: flex;
  width: 100%;
  justify-content: space-between;
  align-items: center;
  gap: .75rem;
  padding: .6rem .75rem;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fffefa;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
 }
 .commit-item:hover { border-color: var(--green); }
 .commit-item span:first-child { overflow-wrap: anywhere; }
 .commit-item > span:last-child { flex-shrink: 0; }
 .done { color: #234b31; background: #dcebdc; border-radius: 1rem; padding: .1rem .45rem; font-weight: 650; }
 .task-details { border: 0; padding: 0; min-width: 0; margin: 1rem 0 0; }
 label { margin: 0; }
 .task-details, .field-grid { display: grid; gap: .75rem; }
 .field-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); }
</style>
