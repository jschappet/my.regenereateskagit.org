<script lang="ts">
 import { tick } from 'svelte';
 import { beforeNavigate } from '$app/navigation';
 import IdeaTreePhotos from './IdeaTreePhotos.svelte';
 import EnterNotesPreview from './EnterNotesPreview.svelte';
 import { useAutosave } from './autosave';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import EnterStatusBadge from './EnterStatusBadge.svelte';
 import { canComplete, canDo, enterStatuses, getBranch, type EnterStatus } from './entry-status';
 import EnterTree from './EnterTree.svelte';
 import HaradaChart from './HaradaChart.svelte';
 import {haradaRoot,haradaName} from './harada';
 import { moveDestinations } from './move-entry';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import { storyUrl, taskUrl } from './task/tasks';
 import type { Entry } from './sample-tree';
 import { getVisibleEntries, hasStoryDraft, ideaTreePhotos, reconcileCompletion, saveWorkspace, workSetName, type WorkspaceTree } from './workspaces';

 export let draft: Draft;
 export let initialTree: WorkspaceTree;

 const workspaceId = draft.revision.document_id;
 let entries = initialTree.entries;
 let trashedIds = initialTree.trashedIds;
 let photos = ideaTreePhotos(draft);
 let uploadingPhotos = false;
 let photoDialog: IdeaTreePhotos;
 let savedSnapshot = JSON.stringify(initialTree);
 let saving = false;
 let activeId = getVisibleEntries(entries, new Set(trashedIds))[0]?.id ?? 0;
 let actionStatus = '';
 let moveDialog: HTMLDialogElement;
 let moveButton: HTMLButtonElement;
 let destinationId: number | null | undefined;
 let trashSummary: HTMLElement;
 let storageError = '';
 let tree: HTMLDialogElement;
 let menu: HTMLDetailsElement;
 let expanded = true;
 let view: 'tree' | 'harada' = 'tree';
 let chartRoot: number | undefined;
 let editDialog: HTMLDialogElement;
 let editIndex = -1;
 let newEntry: Entry | null = null;
 let addingBaby = false;
 let addingFromChart = false;
 let interestInput: HTMLInputElement;
 $: activeIndex = entries.findIndex(entry => entry.id === activeId);
 $: trashed = new Set(trashedIds);
 $: trashEntries = entries.filter(entry => trashed.has(entry.id));
 $: visibleEntries = getVisibleEntries(entries, trashed);
 $: visibleIds = new Set(visibleEntries.map(entry => entry.id));
 $: chartRoots = visibleEntries.filter(entry => entry.parentId === null || !visibleIds.has(entry.parentId));
 $: if (view === 'harada' && (chartRoot === undefined || !visibleIds.has(chartRoot))) chartRoot = haradaRoot(visibleEntries, activeId) ?? chartRoots[0]?.id;
 $: entriesById = new Map(entries.map(entry => [entry.id, entry]));
 $: workSets = (initialTree.commits ?? []).map(commit => ({
  id: commit.id,
  name: workSetName(commit, entriesById.get(commit.startingEnterId)?.interest),
  taskCount: commit.results.length || getBranch(visibleEntries, commit.startingEnterId).length,
  storyStarted: hasStoryDraft(commit)
 })).reverse();
 $: canStartDo = visibleIds.has(activeId) && canDo(entries[activeIndex]);
 $: canCompleteEdit = editIndex >= 0 && canComplete(visibleEntries, entries[editIndex].id);
 $: destinations = moveDestinations(visibleEntries, activeId);

 $: snapshot = JSON.stringify({ ...initialTree, entries, trashedIds, ...(photos.length || initialTree.photos !== undefined ? { photos } : {}) });
 $: dirty = snapshot !== savedSnapshot;
 const autosave = useAutosave(() => snapshot !== savedSnapshot, save);
 $: autosave.schedule(dirty, !!storageError);
 beforeNavigate(navigation => { if (uploadingPhotos) navigation.cancel(); });

 function taskLink(id: number) {
  return taskUrl(workspaceId, id);
 }

 function selectEntry(id: number) {
  activeId = id;
  expanded = true;
 }

 function openChartEditor(id:number) {
  selectEntry(id);
  void openEditor(id);
 }

 function addChartChild(id:number) {
  selectEntry(id);
  void addEntry(id,true,true);
 }

 async function openEditor(id: number) {
  editIndex = entries.findIndex(entry => entry.id === id);
  newEntry = null;
  await tick();
  editDialog.showModal();
  interestInput.focus();
 }

 async function addEntry(parentId: number | null, asBaby = false, fromChart = false) {
  addingBaby = asBaby;
  addingFromChart = fromChart;
  const id = Math.max(...entries.map(entry => entry.id)) + 1;
  editIndex = -1;
  newEntry = { id, parentId, interest: '', status: 'Active', tags: [], location: '', notes: '' };
  if (menu) menu.open = false;
  await tick();
  editDialog.showModal();
  interestInput.focus();
 }

 function finishEditing() {
  if (newEntry) {
   if (!newEntry.interest.trim()) return;
   const entry = { ...newEntry, interest: newEntry.interest.trim() };
   const position = addingFromChart ? entries.length : activeIndex + 1;
   const added = [...entries.slice(0, position), entry, ...entries.slice(position)];
   entries = reconcileCompletion(added, trashedIds, addingBaby ? entry.parentId : undefined, initialTree.commits);
   selectEntry(entry.id);
  }
  editDialog.close();
 }

 function openMove() {
  destinationId = undefined;
  moveDialog.showModal();
 }

 async function moveEntry() {
  const destination = destinations.find(item => item.id === destinationId);
  if (!destination) return;
  const entry = entries[activeIndex];
  const moved = [...entries.filter(item => item.id !== entry.id), { ...entry, parentId: destination.id }];
  entries = reconcileCompletion(moved, trashedIds, undefined, initialTree.commits);
  actionStatus = `Moved “${entry.interest.trim() || 'Untitled Enter'}” to ${destination.label}.`;
  moveDialog.close();
  await tick();
  moveButton?.focus();
 }

 async function moveToTrash() {
  const entry = entries[activeIndex];
  if (!window.confirm(`Move “${entry.interest.trim() || 'Untitled Enter'}” and its descendants to Trash?`)) return;
  trashedIds = [...trashedIds, entry.id];
  const remaining = getVisibleEntries(entries, new Set(trashedIds));
  const next = remaining.find(candidate => candidate.id === entry.parentId) ?? remaining[0];
  if (next) selectEntry(next.id);
  actionStatus = `Moved “${entry.interest.trim() || 'Untitled Enter'}” to Trash.`;
  await tick();
  trashSummary.focus();
 }

 function restoreEntry(entry: Entry) {
  trashedIds = trashedIds.filter(id => id !== entry.id);
  entries = reconcileCompletion(entries, trashedIds, undefined, initialTree.commits);
  if (!visibleEntries.length) selectEntry(entry.id);
  actionStatus = `Restored “${entry.interest.trim() || 'Untitled Enter'}”.`;
  trashSummary.focus();
 }

 function changeStatus(status: EnterStatus) {
  if (status === 'Completed' && !canCompleteEdit) return;
  entries[editIndex].status = status;
  entries = reconcileCompletion(entries, trashedIds, undefined, initialTree.commits);
 }

 function startDo(id: number) {
  if (!canStartDo) return;
  void leaveWorkspace(`/enter/do/?workspace=${encodeURIComponent(workspaceId)}&enter=${id}`);
 }

 let navigating = false;

 async function leaveWorkspace(destination: string) {
  if (navigating || uploadingPhotos) return;
  navigating = true;
  try {
   if (await autosave.flush()) window.location.assign(destination);
  } finally {
   navigating = false;
  }
 }

 async function save() {
  const submitted = snapshot;
  saving = true;
  storageError = '';
  try {
   draft = await saveWorkspace(draft.title, JSON.parse(submitted), draft, workspaceId);
   savedSnapshot = submitted;
   return true;
  } catch (error) {
   storageError = error instanceof ApiError && error.status === 409
    ? 'A newer version was saved elsewhere. Your edits are still here.'
    : message(error);
   return false;
  } finally {
   saving = false;
  }
 }
</script>

<svelte:head>
 <title>{draft.title} · Idea Trees</title>
</svelte:head>

<div class="enter-shell">
 <header>
  <a class="text-link" href="/enter/" on:click|preventDefault={() => leaveWorkspace('/enter/')}>Idea Trees</a>
  <h1>{draft.title}</h1>
  <div class="workspace-actions">
   <p class="fine" role="status">{saving ? 'Saving…' : storageError ? 'Changes could not be saved' : dirty ? 'Saving soon…' : 'Saved'}</p>
   <div class="workspace-buttons">
    <button type="button" class="button compact" aria-haspopup="dialog" disabled={navigating} on:click={() => photoDialog.open()}>{photos.length ? 'Photos' : 'Add photos'}</button>
    <button type="button" class="button primary" disabled={navigating || uploadingPhotos || !canStartDo} on:click={() => startDo(activeId)}>DO</button>
    <button type="button" class="button" disabled={navigating || uploadingPhotos} on:click={() => leaveWorkspace('/enter/')}>Close</button>
   </div>
  </div>
 </header>

 <IdeaTreePhotos bind:this={photoDialog} bind:photos bind:uploading={uploadingPhotos} disabled={navigating} />

 {#if visibleEntries.length}
  <div class="row wrap view-switch" role="group" aria-label="Idea Tree view">
   <button type="button" class="button compact" class:primary={view==='tree'} aria-pressed={view==='tree'} on:click={() => view='tree'}>Tree</button>
   <button type="button" class="button compact" class:primary={view==='harada'} aria-pressed={view==='harada'} on:click={() => { chartRoot=haradaRoot(visibleEntries,activeId); view='harada'; }}>Harada chart</button>
  </div>
  {#if view==='harada' && chartRoot!==undefined}
   {#if chartRoots.length>1}<label>Chart goal <select bind:value={chartRoot} on:change={() => {if (chartRoot!==undefined) selectEntry(chartRoot);}}>{#each chartRoots as root (root.id)}<option value={root.id}>{haradaName(root)}</option>{/each}</select></label>{/if}
   {#key chartRoot}<HaradaChart entries={visibleEntries} rootId={chartRoot} openEntry={openChartEditor} {selectEntry} openLabel="Edit Enter" addChild={addChartChild} />{/key}
   <p class="fine">The DO button uses the currently selected Enter: {entries[activeIndex] ? haradaName(entries[activeIndex]) : 'None'}. Select a cell to choose an Enter, or switch back to Tree.</p>
  {/if}
 {/if}
 <div class="panel inline-tree" hidden={!visibleEntries.length || view==='harada'}>
  <EnterTree entries={visibleEntries} {activeId} {taskLink} {openEditor} select={selectEntry}>
   {#snippet editEntry()}
     <section class="enter-card" class:collapsed={!expanded} aria-label="Enter details">
      <div class="active-title">
       <div class="enter-name">
        <button type="button" class="enter-disclosure" aria-expanded={expanded} aria-controls="active-enter-details" on:click={() => { expanded = !expanded; }}>
         <span aria-hidden="true">{expanded ? '▾' : '▸'}</span>
         {entries[activeIndex].interest.trim() || 'Untitled Enter'}
        </button>
        {#if entries[activeIndex].status !== 'In Progress' || entries[activeIndex].parentId === null}
         <EnterStatusBadge status={entries[activeIndex].status} href={taskLink(activeId)} linkLabel="In Progress: open task page" />
        {/if}
        <button type="button" class="icon-button edit-name" aria-label="Edit Enter" title="Edit Enter" on:click={() => openEditor(activeId)}>
         <span aria-hidden="true">✎</span>
        </button>
       </div>
      </div>
      <EnterNotesPreview notes={entries[activeIndex].notes} />
      <div id="active-enter-details" hidden={!expanded}>
       <div class="row wrap enter-actions">
        <details class="add-more" bind:this={menu}>
         <summary class="button">Add More</summary>
         <ul>
          <li><button type="button" class="button" on:click={() => addEntry(activeId, true)}>Add Baby</button></li>
          <li><button type="button" class="button" on:click={() => addEntry(entries[activeIndex].parentId)}>Add Peer</button></li>
          <li><button type="button" class="button" on:click={() => { menu.open = false; tree.showModal(); }}>See Tree</button></li>
         </ul>
        </details>
        <button type="button" class="button" bind:this={moveButton} disabled={!destinations.length} on:click={openMove}>Move Enter</button>
        <button type="button" class="button" on:click={moveToTrash}>Move to Trash</button>
       </div>
      </div>
     </section>
   {/snippet}
  </EnterTree>
 </div>

 {#if !visibleEntries.length}
  <p>No Enters in the tree.</p>
 {/if}
 {#if storageError}
  <p class="alert" role="alert">{storageError}</p>
  <button type="button" class="button" on:click={() => autosave.flush()}>Retry save</button>
 {/if}

 {#if workSets.length}
  <section class="panel work-sets" aria-labelledby="workspace-work-sets">
   <h2 id="workspace-work-sets">Work sets</h2>
   <ul>
    {#each workSets as workSet (workSet.id)}
     <li class="row wrap between">
      <span><strong>{workSet.name}</strong> <span class="fine">· {workSet.taskCount} {workSet.taskCount === 1 ? 'task' : 'tasks'}</span></span>
      {#if workSet.storyStarted}
       <a class="text-link" href={storyUrl(workspaceId, workSet.id)} aria-label={`Open story draft for ${workSet.name}`}>Story draft</a>
      {/if}
     </li>
    {/each}
   </ul>
  </section>
 {/if}

 <details class="panel trash">
  <summary bind:this={trashSummary}>Trash ({trashEntries.length})</summary>
  {#if trashEntries.length}
   <ul>
    {#each trashEntries as entry (entry.id)}
     <li>
      <span>{entry.interest.trim() || 'Untitled Enter'}</span>
      {#if entry.status !== 'In Progress'}<EnterStatusBadge status={entry.status} />{/if}
      {#if entry.parentId !== null && !visibleIds.has(entry.parentId)}
       <small>Restore its parent first.</small>
      {:else}
       <button type="button" class="button" on:click={() => restoreEntry(entry)}>Restore</button>
      {/if}
     </li>
    {/each}
   </ul>
  {:else}
   <p>Trash is empty.</p>
  {/if}
 </details>
 <p role="status">{actionStatus}</p>

 <dialog class="modal" bind:this={editDialog} aria-labelledby="edit-enter-heading" on:close={() => { editIndex = -1; newEntry = null; }}>
  <h2 id="edit-enter-heading">{newEntry ? 'New Enter' : 'Edit Enter'}</h2>
  <form on:submit|preventDefault={finishEditing}>
   {#if newEntry}
    <label>Enter name <input bind:this={interestInput} bind:value={newEntry.interest} required /></label>
   {:else if editIndex >= 0}
    <label>Enter name <input bind:this={interestInput} bind:value={entries[editIndex].interest} /></label>
    <label>Status
     <select value={entries[editIndex].status} on:change={(event) => changeStatus(event.currentTarget.value as EnterStatus)}>
      {#each enterStatuses as status}<option value={status} disabled={status === 'Completed' && !canCompleteEdit}>{status}</option>{/each}
     </select>
    </label>
    {#if !canCompleteEdit}<p class="fine">Complete all subtasks before marking this Enter Completed.</p>{/if}
    <TagEditor bind:tags={entries[editIndex].tags} />
    <p>Location</p>
    {#key editIndex}<EnterLocationWidget bind:location={entries[editIndex].location} />{/key}
    <label>Details <textarea rows="3" bind:value={entries[editIndex].notes}></textarea></label>
    <p class="fine" role="status">{saving ? 'Saving…' : storageError ? 'Changes could not be saved' : dirty ? 'Saving soon…' : 'Saved'}</p>
   {/if}
   <div class="row wrap move-actions">
    <button type="submit" class="button primary">{newEntry ? 'Add Enter' : 'Done'}</button>
    {#if newEntry}<button type="button" class="button" on:click={() => editDialog.close()}>Cancel</button>{/if}
   </div>
  </form>
 </dialog>

 <dialog class="modal" bind:this={moveDialog} aria-labelledby="move-heading">
  <h2 id="move-heading">Move Enter</h2>
  <p>{entries[activeIndex]?.interest.trim() || 'Untitled Enter'}</p>
  <form on:submit|preventDefault={moveEntry}>
   <label for="move-destination">Move under</label>
   <select id="move-destination" bind:value={destinationId}>
    <option value={undefined} disabled>Choose a destination</option>
    {#each destinations as destination (destination.id)}
     <option value={destination.id}>{destination.label}</option>
    {/each}
   </select>
   <div class="row wrap move-actions">
    <button type="submit" class="button primary" disabled={destinationId === undefined}>Move</button>
    <button type="button" class="button" on:click={() => moveDialog.close()}>Cancel</button>
   </div>
  </form>
 </dialog>

 <dialog class="modal" bind:this={tree} aria-labelledby="tree-heading">
  <h2 id="tree-heading">Enter tree</h2>
  <EnterTree entries={visibleEntries} {activeId} {taskLink} select={(id) => { selectEntry(id); tree.close(); }} />
  <button type="button" class="button" on:click={() => tree.close()}>Close</button>
 </dialog>
</div>

<style>
 .work-sets { margin-top: 1rem; }
 .work-sets h2 { margin: 0 0 .5rem; }
 .work-sets ul { list-style: none; margin: 0; padding: 0; }
 .work-sets li { padding-block: .4rem; }
 .work-sets li + li { border-top: 1px solid var(--line); }
 h1 { margin: 0; }
 #move-destination { max-width: 100%; }
 .move-actions { margin-top: 1rem; }
 .workspace-actions, .workspace-buttons, .enter-name {
  display: flex;
  align-items: center;
  gap: .5rem;
 }
 .workspace-actions {
  justify-content: space-between;
  flex-wrap: wrap;
  margin: .5rem 0 1rem;
 }
 .workspace-actions p { margin: 0; }
 .workspace-buttons { flex-wrap: wrap; margin-left: auto; }
 .inline-tree, .trash, .view-switch { margin-bottom: 1rem; }
 .inline-tree[hidden] {display:none;}

 .inline-tree :global(ul.enter-tree) { list-style: none; margin: 0; padding: 0; }
 .inline-tree :global(li > ul.enter-tree) {
  border-left: 1px solid var(--line);
  margin-left: .65rem;
  padding-left: clamp(.5rem, 2.5vw, 1.25rem);
 }
 .inline-tree :global(.enter-tree-title > .text-button), .enter-disclosure {
  border: 0;
  padding: .45rem;
  background: transparent;
  color: inherit;
  font-size: 1rem;
  text-align: left;
  overflow-wrap: anywhere;
 }
 .inline-tree :global(.enter-tree-title) { display: flex; align-items: center; flex-wrap: wrap; gap: .25rem; }
 .inline-tree :global(.enter-tree-title > .text-button) { min-width: 0; }
 .enter-name { flex-wrap: wrap; }
 .enter-card { margin: .25rem 0; padding: .75rem; border: 1px solid var(--line); border-radius: 6px; }
 .enter-card.collapsed { padding: .25rem; }
 .active-title { background: #e9eddf; border-radius: 6px; }
 .enter-name { padding: .25rem; }
 .enter-disclosure { font-weight: 650; }
 .edit-name { flex: none; font-size: 1.1rem; }

 .enter-actions { margin-top: 1rem; }
 .add-more { position: relative; }
 .add-more summary::after { content: " ▾"; }
 .add-more ul {
  position: absolute;
  z-index: 1;
  min-width: 9rem;
  list-style: none;
  margin: .25rem 0 0;
  padding: .4rem;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fffefa;
 }
 .add-more li + li, .trash li + li { margin-top: .4rem; }
 .add-more button { justify-content: flex-start; width: 100%; }
 .trash summary { cursor: pointer; font-weight: 650; }
 .trash li button { margin-left: .5rem; }
 .trash li small { display: block; }
</style>
