<script lang="ts">
 import { goto } from '$app/navigation';
 import { tick } from 'svelte';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import type { Entry } from '../sample-tree';
 import { getVisibleEntries, initialCommitResult, reconcileCompletion, saveWorkspace, withWorkCommit, type WorkspaceTree } from '../workspaces';
 import { canComplete, canDo, currentWorkSets, enterStatuses, getBranch, getDoEntries } from '../entry-status';
 import { taskUrl } from '../task/tasks';
 import WorkSet from './WorkSet.svelte';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let selectedId: number;
 export let initialName = '';

 let dialog: HTMLDialogElement;
 let nameField: HTMLInputElement;
 let pending: Entry | null = null;
 let heading = '';
 let saving = false;
 let error = '';
 let commitError = '';
 let committing = false;
 let committed = false;
 let status = '';
 let name = initialName;
 let startDate = '';
 let endDate = '';
 let estimatedMinutes: number | undefined;
 let checkedIds = new Set(getWorkBranch(tree, selectedId).filter(canDo).map(entry => entry.id));

 $: entries = getWorkBranch(tree, selectedId);
 $: selected = entries.find(entry => entry.id === selectedId);
 $: editingExisting = !!pending && tree.entries.some(entry => entry.id === pending?.id);
 $: canCompleteEdit = !!pending && canComplete(entries, pending.id);
 $: currentSets = currentWorkSets(tree.commits);
 $: displayEntries = getDoEntries(entries);
 $: canCommit = canDo(selected) && entries.some(entry => checkedIds.has(entry.id) && canDo(entry)) && !!name.trim() && !saving;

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
  if ((!canCommit && !committed) || saving) return;
  saving = true;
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
   saving = false;
  }
 }

 async function openEditor(entry: Entry, title: string) {
  if (saving || committed) return;
  pending = entry;
  heading = title;
  error = '';
  status = '';
  await tick();
  dialog.showModal();
  nameField.focus();
 }

 function editEntry(entry: Entry) {
  const original = entries.find(item => item.id === entry.id);
  if (original) void openEditor({ ...original, tags: [...original.tags] }, 'Edit Enter');
 }

 function addChild(parent: Entry) {
  const id = Math.max(...tree.entries.map(entry => entry.id)) + 1;
  void openEditor(
   { id, parentId: parent.id, interest: '', status: 'Active', tags: [], location: '', notes: '' },
   `Add Baby to ${parent.interest.trim() || 'Untitled Enter'}`
  );
 }

 async function save() {
  if (!pending || !pending.interest.trim() || saving) return;
  const entry = { ...pending, interest: pending.interest.trim() };
  if (entry.status === 'Completed' && !canCompleteEdit) return;
  const existing = tree.entries.some(item => item.id === entry.id);
  const updatedEntries = existing ? tree.entries.map(item => item.id === entry.id ? entry : item) : [...tree.entries, entry];
  const updated = {
   ...tree,
   entries: reconcileCompletion(updatedEntries, tree.trashedIds, existing ? undefined : entry.parentId, tree.commits)
  };
  saving = true;
  error = '';
  try {
   draft = await saveWorkspace(draft.title, updated, draft, draft.revision.document_id);
   tree = updated;
   if (!canDo(entry)) {
    const next = new Set(checkedIds);
    next.delete(entry.id);
    checkedIds = next;
   } else if (!existing && entry.parentId !== null && checkedIds.has(entry.parentId)) {
    checkedIds = new Set([...checkedIds, entry.id]);
   }
   dialog.close();
   status = existing ? 'Enter saved.' : 'Child Enter added.';
  } catch (cause) {
   error = cause instanceof ApiError && cause.status === 409
    ? 'A newer workspace version was saved elsewhere. Your edits are still here.'
    : message(cause);
  } finally {
   saving = false;
  }
 }
</script>

<div class="do-actions">
 <button class="button primary" type="submit" form="do-timing" disabled={!canCommit && !committed || saving}>{committing ? 'Saving…' : committed ? 'Open Task' : 'Commit'}</button>
</div>
{#if commitError}<p class="alert" role="alert">{commitError}</p>{/if}
{#if selected && canDo(selected)}
 <p>{draft.title} · Starting Enter <strong>{selected.interest.trim() || 'Untitled Enter'}</strong></p>
 <fieldset class="panel">
  <legend>Choose your work set</legend>
  <label>Work set name
   <input form="do-timing" bind:value={name} required maxlength="160" placeholder="e.g. Prepare the garden for winter" />
  </label>
  <WorkSet entries={displayEntries} workspaceId={draft.revision.document_id} {currentSets} parentId={selected.parentId} {selectedId} {checkedIds} {toggleBranch} {editEntry} {addChild} />
 </fieldset>
{:else}
 <p role="status">Choose an eligible starting Enter in the workspace to continue.</p>
{/if}
<p role="status">{status}</p>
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

<dialog class="modal" bind:this={dialog} aria-labelledby="edit-enter-heading" on:cancel={(event) => { if (saving) event.preventDefault(); }}>
 <h2 id="edit-enter-heading">{heading}</h2>
 {#if pending}
  <form on:submit|preventDefault={save}>
   <label>Enter name <input bind:this={nameField} bind:value={pending.interest} required disabled={saving} /></label>
   {#if editingExisting}
    <label>Status
     <select bind:value={pending.status} disabled={saving}>
      {#each enterStatuses as option}<option value={option} disabled={option === 'Completed' && !canCompleteEdit}>{option}</option>{/each}
     </select>
    </label>
    {#if !canCompleteEdit}<p class="fine">Complete all subtasks before marking this Enter Completed.</p>{/if}
   {/if}
   <TagEditor bind:tags={pending.tags} disabled={saving} />
   <p>Location</p>
   <EnterLocationWidget bind:location={pending.location} disabled={saving} />
   <label>Details <textarea rows="3" bind:value={pending.notes} disabled={saving}></textarea></label>
   {#if error}<p class="alert" role="alert">{error}</p>{/if}
   <div class="row wrap">
    <button type="submit" class="button primary" disabled={saving || !pending.interest.trim()}>{saving ? 'Saving…' : 'Done'}</button>
    <button type="button" class="button" disabled={saving} on:click={() => dialog.close()}>Cancel</button>
   </div>
  </form>
 {/if}
</dialog>

<style>
 .do-actions { display: flex; justify-content: flex-end; margin: .5rem 0 1rem; }
 fieldset { margin-bottom: 1rem; }
 .timing { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem; }
 .timing label { margin: 0; }
 legend { font-weight: 700; }
 form .row { margin-top: 1rem; }
</style>
