<script lang="ts">
 import { tick } from 'svelte';
 import EnterNotesPreview from './EnterNotesPreview.svelte';
 import { useAutosave } from './autosave';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import EnterStatusBadge from './EnterStatusBadge.svelte';
 import { canComplete, canDo, currentWorkSets, enterStatuses, type EnterStatus } from './entry-status';
 import EnterTree from './EnterTree.svelte';
 import { moveDestinations } from './move-entry';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import type { Entry } from './sample-tree';
 import { getVisibleEntries, reconcileCompletion, saveWorkspace, workSetUrl, type CommitResult, type WorkCommit, type WorkspaceTree } from './workspaces';

 export let draft: Draft;
 export let initialTree: WorkspaceTree;

 const workspaceId = draft.revision.document_id;
 let entries = initialTree.entries;
 let trashedIds = initialTree.trashedIds;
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
 let editDialog: HTMLDialogElement;
 let editIndex = -1;
 let newEntry: Entry | null = null;
 let addingBaby = false;
 let interestInput: HTMLInputElement;
 $: activeIndex = entries.findIndex(entry => entry.id === activeId);
 $: trashed = new Set(trashedIds);
 $: trashEntries = entries.filter(entry => trashed.has(entry.id));
 $: visibleEntries = getVisibleEntries(entries, trashed);
 $: visibleIds = new Set(visibleEntries.map(entry => entry.id));
 $: canStartDo = visibleIds.has(activeId) && canDo(entries[activeIndex]);
 $: canCompleteEdit = editIndex >= 0 && canComplete(visibleEntries, entries[editIndex].id);
 $: destinations = moveDestinations(visibleEntries, activeId);
 $: currentSets = currentWorkSets(initialTree.commits);
 $: workSetLink = linkToWorkSet(currentSets);
 $: workByEntry = groupWork(initialTree.commits);

 $: snapshot = JSON.stringify({ ...initialTree, entries, trashedIds });
 $: dirty = snapshot !== savedSnapshot;
 const autosave = useAutosave(() => snapshot !== savedSnapshot, save);
 $: autosave.schedule(dirty, !!storageError);

 function linkToWorkSet(sets: Map<number, string>) {
  return (id: number) => workSetUrl(workspaceId, sets.get(id));
 }

 function groupWork(commits: WorkspaceTree['commits']) {
  const work = new Map<number, { commit: WorkCommit; result?: CommitResult }[]>();
  for (const commit of [...(commits ?? [])].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))) {
   const results = new Map<number, CommitResult | undefined>(commit.results.map(result => [result.entryId, result]));
   if (!results.has(commit.startingEnterId)) results.set(commit.startingEnterId, undefined);
   for (const [id, result] of results) {
    const history = work.get(id) ?? [];
    history.push({ commit, result });
    work.set(id, history);
   }
  }
  return work;
 }

 function selectEntry(id: number) {
  activeId = id;
  expanded = true;
 }

 async function openEditor(id: number) {
  editIndex = entries.findIndex(entry => entry.id === id);
  newEntry = null;
  await tick();
  editDialog.showModal();
  interestInput.focus();
 }

 async function addEntry(parentId: number | null, asBaby = false) {
  addingBaby = asBaby;
  const id = Math.max(...entries.map(entry => entry.id)) + 1;
  editIndex = -1;
  newEntry = { id, parentId, interest: '', status: 'Active', tags: [], location: '', notes: '' };
  menu.open = false;
  await tick();
  editDialog.showModal();
  interestInput.focus();
 }

 function finishEditing() {
  if (newEntry) {
   if (!newEntry.interest.trim()) return;
   const entry = { ...newEntry, interest: newEntry.interest.trim() };
   const position = activeIndex + 1;
   const added = [...entries.slice(0, position), entry, ...entries.slice(position)];
   entries = reconcileCompletion(added, trashedIds, addingBaby ? entry.parentId : undefined);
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
  entries = reconcileCompletion(moved, trashedIds);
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
  entries = reconcileCompletion(entries, trashedIds);
  if (!visibleEntries.length) selectEntry(entry.id);
  actionStatus = `Restored “${entry.interest.trim() || 'Untitled Enter'}”.`;
  trashSummary.focus();
 }

 function changeStatus(status: EnterStatus) {
  if (status === 'Completed' && !canCompleteEdit) return;
  entries[editIndex].status = status;
  entries = reconcileCompletion(entries, trashedIds);
 }

 function startDo(id: number) {
  if (!canStartDo) return;
  void leaveWorkspace(`/enter/do/?workspace=${encodeURIComponent(workspaceId)}&enter=${id}`);
 }

 let navigating = false;

 async function leaveWorkspace(destination: string) {
  if (navigating) return;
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
 <title>{draft.title} · Enter Workspaces</title>
</svelte:head>

<main class="enter-shell">
 <header>
  <a class="text-link" href="/enter/" on:click|preventDefault={() => leaveWorkspace('/enter/')}>Enter Workspaces</a>
  <h1>{draft.title}</h1>
  <div class="workspace-actions">
   <p class="fine" role="status">{saving ? 'Saving…' : storageError ? 'Changes could not be saved' : dirty ? 'Saving soon…' : 'Saved'}</p>
   <div class="workspace-buttons">
    <button type="button" class="button primary" disabled={navigating || !canStartDo} on:click={() => startDo(activeId)}>DO</button>
    <button type="button" class="button" disabled={navigating} on:click={() => leaveWorkspace('/enter/')}>Close</button>
   </div>
  </div>
 </header>

 <div class="panel inline-tree" hidden={!visibleEntries.length}>
  <EnterTree entries={visibleEntries} {activeId} {workSetLink} {committedWork} {openEditor} select={selectEntry}>
   {#snippet editEntry()}
     <section class="enter-card" class:collapsed={!expanded} aria-label="Enter details">
      <div class="active-title">
       <div class="enter-name">
        <button type="button" class="enter-disclosure" aria-expanded={expanded} aria-controls="active-enter-details" on:click={() => { expanded = !expanded; }}>
         <span aria-hidden="true">{expanded ? '▾' : '▸'}</span>
         {entries[activeIndex].interest.trim() || 'Untitled Enter'}
        </button>
        <EnterStatusBadge status={entries[activeIndex].status} href={workSetLink(activeId)} />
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

 {#snippet committedWork(entryId: number)}
  {@const history = workByEntry.get(entryId)}
  {#if history?.length}
   <details class="committed-work">
    <summary>Committed work ({history.length})</summary>
    <ul>
     {#each history as { commit, result } (commit.id)}
      <li>
       <a class="text-link" href={`/enter/commit/?${new URLSearchParams({workspace: workspaceId, commit: commit.id})}`}>
        {new Date(commit.savedAt).toLocaleString()}
       </a>
       {#if result?.status === 'done'}<small>Completed</small>{/if}
       {#if result?.status === 'postponed'}<small>Postponed</small>{/if}
       {#if result?.notes}<p>{result.notes}</p>{/if}
      </li>
     {/each}
    </ul>
   </details>
  {/if}
 {/snippet}

 <details class="panel trash">
  <summary bind:this={trashSummary}>Trash ({trashEntries.length})</summary>
  {#if trashEntries.length}
   <ul>
    {#each trashEntries as entry (entry.id)}
     <li>
      <span>{entry.interest.trim() || 'Untitled Enter'}</span>
      <EnterStatusBadge status={entry.status} href={workSetLink(entry.id)} />
      {#if entry.parentId !== null && !visibleIds.has(entry.parentId)}
       <small>Restore its parent first.</small>
      {:else}
       <button type="button" class="button" on:click={() => restoreEntry(entry)}>Restore</button>
      {/if}
      {@render committedWork(entry.id)}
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
    <label>Notes <textarea rows="3" bind:value={entries[editIndex].notes}></textarea></label>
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
  <EnterTree entries={visibleEntries} {activeId} {workSetLink} select={(id) => { selectEntry(id); tree.close(); }} />
  <button type="button" class="button" on:click={() => tree.close()}>Close</button>
 </dialog>
</main>

<style>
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
 .inline-tree, .trash { margin-bottom: 1rem; }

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
 .committed-work { margin: .25rem .45rem .5rem; overflow-wrap: anywhere; }
 .committed-work summary { cursor: pointer; }
 .committed-work ul { padding-inline-start: 1.25rem; }
 .committed-work small { margin-inline-start: .35rem; }
 .committed-work p { margin: .25rem 0; }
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
