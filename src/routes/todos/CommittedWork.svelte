<script lang="ts">
 import { onMount } from 'svelte';
 import type { Entry } from '../enter/sample-tree';
 import type { Draft } from '$lib/types';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { graph, message, notify, workspaceError } from '$lib/workspace';
 import { washingtonDate } from '$lib/timesheet.mjs';
 import { openCommittedEnters } from '../enter/entry-status';
 import { getVisibleEntries, readWorkspaceTree, workspaceType, workSetName, type WorkCommit } from '../enter/workspaces';
 import { effortTotals, formatEffort, taskEffortKey } from '../enter/task/effort';
 import TaskEffort from '../enter/task/TaskEffort.svelte';
 import TaskMarkdown from '../enter/task/TaskMarkdown.svelte';
 import { completeTask, dateLabel, enterName, loadTask, saveTaskStory, taskUrl, type Task } from '../enter/task/tasks';

 import { openTaskNote, taskNoteDrafts, taskNoteKey, type TaskNote } from '../enter/task/task-notes';

 export let documents: Draft[];
 export let loading: boolean;
 export let userId: number | undefined;

 const actions = ['Notes', 'Story', 'Record effort', 'Complete'] as const;
 type Action = typeof actions[number];
 let dialog: HTMLDialogElement;
 let editor: TaskMarkdown | undefined;
 let action: Action = 'Notes';
 let task: Task | undefined;
 let note: TaskNote | undefined;
 let opening = false;
 let busy = false;
 let error = '';
 let request = 0;

 type WorkRow = ReturnType<typeof openCommittedEnters>[number] & { dueDate?: string };
 type WorkGroup = { draft: Draft; root: Entry; entries: Entry[]; rows: WorkRow[] };
 type WorkSetSummary = { draft: Draft; entry: Entry; commit: WorkCommit };
 let view: 'A' | 'B' | 'C' = 'A';
 onMount(() => {
  const saved = sessionStorage.getItem('committed-work-view');
  if (saved === 'B' || saved === 'C') view = saved;
 });

 function selectView(next: typeof view) {
  view = next;
  sessionStorage.setItem('committed-work-view', next);
 }

 $: ({ groups, workSets, unavailable } = collectWork(documents, userId));
 $: hasWork = (view === 'C' ? workSets : groups).length > 0;
 $: totals = effortTotals($graph.work);
 $: notes = taskNoteDrafts(documents, userId);

 function collectWork(drafts: Draft[], ownerId: number | undefined) {
  const groups: WorkGroup[] = [];
  const workSets: WorkSetSummary[] = [];
  let unavailable = 0;
  for (const draft of drafts) {
   if (ownerId === undefined || draft.submitted_by !== ownerId || draft.doc_type !== workspaceType) continue;
   try {
    const tree = readWorkspaceTree(draft);
    const entries = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    const byRoot = new Map<number, WorkGroup>();
    function groupFor(entry: Entry) {
     let root = entry;
     while (root.parentId !== null) root = byId.get(root.parentId)!;
     const group = byRoot.get(root.id) ?? { draft, root, entries: [], rows: [] };
     byRoot.set(root.id, group);
     return group;
    }
    for (const entry of entries) groupFor(entry).entries.push(entry);
    const openWork = openCommittedEnters(entries, tree.commits);
    for (const commit of new Set(openWork.map(work => work.commit))) {
     const entry = byId.get(commit.startingEnterId);
     if (entry) workSets.push({ draft, entry, commit });
    }
    for (const work of openWork) {
     groupFor(work.entry).rows.push({
      ...work, dueDate: work.status === 'done' ? undefined : work.commit.timing?.endDate || undefined
     });
    }
    for (const group of byRoot.values()) {
     if (!group.rows.length) continue;
     group.rows.sort((a, b) => compareDates(a, b) || enterName(a.entry).localeCompare(enterName(b.entry)));
     groups.push(group);
    }
   } catch { unavailable += 1; }
  }
  groups.sort((a, b) => compareDates(a.rows[0], b.rows[0]) || enterName(a.root).localeCompare(enterName(b.root)));
  workSets.sort((a, b) => (a.commit.timing?.endDate || '9999').localeCompare(b.commit.timing?.endDate || '9999')
   || enterName(a.entry).localeCompare(enterName(b.entry)));
  return { groups, workSets, unavailable };
 }

 function effortLabel(minutes: number, unavailable: boolean) {
  return unavailable ? '—' : formatEffort(minutes);
 }

 function compareDates(a: WorkRow, b: WorkRow) {
  return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
 }

 async function open(next: Action, workspace: string, id: number) {
  const activeRequest = ++request;
  action = next;
  task = undefined;
  note = undefined;
  editor = undefined;
  error = '';
  opening = true;
  dialog.showModal();
  try {
   const loaded = await loadTask(workspace, id);
   const privateNote = next === 'Notes' ? await openTaskNote(loaded) : undefined;
   if (activeRequest === request) {
    task = loaded;
    note = privateNote;
   }
  } catch (cause) {
   if (activeRequest === request) error = message(cause);
  } finally {
   if (activeRequest === request) opening = false;
  }
 }

 async function close() {
  if (busy) return;
  if (editor) {
   busy = true;
   try {
    if (!await editor.flush()) return;
   } finally { busy = false; }
  }
  request += 1;
  dialog.close();
  task = undefined;
 }

 async function complete() {
  if (!task?.work || task.work.blockers.length || busy) return;
  busy = true;
  error = '';
  try {
   await completeTask(task, washingtonDate());
   notify('Enter completed.');
   dialog.close();
   task = undefined;
  } catch (cause) { error = message(cause); }
  finally { busy = false; }
 }
</script>

<section aria-label="Committed work">
 <div class="row wrap view-switch" role="group" aria-label="Committed work view">
  <button type="button" class="button small" class:primary={view === 'A'} aria-pressed={view === 'A'} on:click={() => selectView('A')}>A · Task rows</button>
  <button type="button" class="button small" class:primary={view === 'B'} aria-pressed={view === 'B'} on:click={() => selectView('B')}>B · Main Enters</button>
  <button type="button" class="button small" class:primary={view === 'C'} aria-pressed={view === 'C'} on:click={() => selectView('C')}>C · Main Enters</button>
 </div>
 {#if loading && !hasWork}
  <p role="status">Loading committed work…</p>
 {:else if !hasWork && !unavailable}
  <p class="panel">No open committed work in your <a class="text-link" href="/enter/">Enter Workspaces</a>.</p>
 {/if}
 {#if unavailable}
  <p class="alert" role="alert">Couldn’t load committed work from {unavailable} {unavailable === 1 ? 'workspace' : 'workspaces'}.</p>
 {/if}
 {#if view === 'C'}
  {#each workSets as { draft, entry, commit } (`${draft.revision.document_id}:${commit.id}`)}
   {@const estimate = commit.timing?.estimatedMinutes}
   {@const dueDate = commit.timing?.endDate}
   <article class="work-group work-set">
    <h3><a class="text-link" href={taskUrl(draft.revision.document_id, entry.id)}>{workSetName(commit, entry.interest)}</a></h3>
    <div class="row wrap">
     <span>Estimated effort · {estimate == null ? 'Unspecified' : formatEffort(estimate)}</span>
     <span>Due · {#if dueDate}<time datetime={dueDate}>{dateLabel(dueDate)}</time>{:else}No date{/if}</span>
    </div>
   </article>
  {/each}
 {:else}
  {#each groups as { draft, root, entries, rows } (taskEffortKey(draft.revision.document_id, root.id))}
   {@const workspaceId = draft.revision.document_id}
   {@const rootWork = rows.find(row => row.entry.id === root.id)}
   {@const taskRows = view === 'A' ? rows : rows.filter(row => row !== rootWork)}
   <div class="work-group" class:main-enter={view === 'B'}>
    <div class="group-heading">
     <h3><a class="text-link" href={taskUrl(workspaceId, root.id)}>{enterName(root)}</a></h3>
     {#if draft.title !== enterName(root)}<small>{draft.title}</small>{/if}
     {#if view === 'B'}
      <p><strong>Total effort</strong> {effortLabel(entries.reduce((sum, entry) => sum + (totals.get(taskEffortKey(workspaceId, entry.id)) ?? 0), 0), loading || !!$workspaceError)}</p>
      {#if rootWork}
       <div class="row wrap root-details">
        {#if rootWork.dueDate}<span>Due <time datetime={rootWork.dueDate}>{dateLabel(rootWork.dueDate)}</time></span>{/if}
        {@render taskStatus(rootWork)}
       </div>
      {/if}
      {@render notePreview(workspaceId, root.id)}
     {/if}
    </div>
    {#if taskRows.length}
     <div class="task-list" role="table" aria-label={view === 'B' ? `Subtasks of ${enterName(root)}` : `Tasks for ${enterName(root)}`}>
      <div class="task-row headings" role="row">
       <span role="columnheader">{view === 'B' ? 'Subtask' : 'Title'}</span>
       <span role="columnheader">Due date</span>
       <span role="columnheader">Effort so far</span>
      </div>
      {#each taskRows as row (row.entry.id)}
       {@render taskRow(workspaceId, row)}
      {/each}
     </div>
    {/if}
   </div>
  {/each}
 {/if}
</section>

{#snippet taskStatus(row: WorkRow)}
 {#if row.status === 'postponed'}<small>Postponed</small>{/if}
 {#if row.blockers.length}<small>Waiting on {row.blockers.map(enterName).join(', ')}</small>{/if}
{/snippet}

{#snippet notePreview(workspaceId: string, entryId: number)}
 {@const privateNote = notes.get(taskNoteKey(workspaceId, entryId))?.body_md}
 {#if privateNote?.trim()}
  <div class="note-preview panel invitation-body">
   <strong>Private notes</strong>
   {@html renderMarkdown(privateNote)}
  </div>
 {/if}
{/snippet}

{#snippet taskRow(workspaceId: string, row: WorkRow)}
 <div class="task-row" role="row">
  <div class="task-name" role="cell">
   <a class="text-link" href={taskUrl(workspaceId, row.entry.id)}>{enterName(row.entry)}</a>
   {@render taskStatus(row)}
   {@render notePreview(workspaceId, row.entry.id)}
  </div>
  <div class="task-date" role="cell">{#if row.dueDate}<time datetime={row.dueDate}>{dateLabel(row.dueDate)}</time>{:else}No date{/if}</div>
  <div class="task-effort" role="cell">
   <span class="effort-label">Effort so far </span>
   {effortLabel(totals.get(taskEffortKey(workspaceId, row.entry.id)) ?? 0, loading || !!$workspaceError)}
  </div>
 </div>
{/snippet}

<dialog class="modal" bind:this={dialog} aria-labelledby="todo-action" on:cancel|preventDefault={close}>
 <h2 id="todo-action">{action}</h2>
 {#if opening}<p role="status">Opening Enter…</p>{/if}
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
 {#if task}
  <p>{enterName(task.entry)}</p>
  {#if action === 'Notes'}
   {#if note}<TaskMarkdown bind:this={editor} label="Private notes" initial={note.initial} persist={note.save} />{/if}
  {:else if action === 'Story'}
   {#if task.work}
    {@const commit = task.work.commit}
    <TaskMarkdown bind:this={editor} label="Private work set story draft" initial={commit.storyMarkdown ?? ''} persist={story => saveTaskStory(task!, commit.id, story)} />
   {:else}
    <p role="status">This Enter no longer has an open work set.</p>
   {/if}
  {:else if action === 'Record effort'}
   <TaskEffort draft={task.draft} entryId={task.entry.id} title={enterName(task.entry)} bind:busy onRecorded={() => notify('Effort recorded.')} />
  {:else if task.work}
   {#if task.work.blockers.length}
    <p>Complete these subtasks first.</p>
    <ul>{#each task.work.blockers as item (item.id)}<li><a class="text-link" href={taskUrl(task.draft.revision.document_id, item.id)}>{enterName(item)}</a></li>{/each}</ul>
   {:else}
    <button type="button" class="button primary" disabled={busy} on:click={complete}>{busy ? 'Completing…' : 'Mark complete'}</button>
   {/if}
  {:else}
   <p role="status">This Enter is no longer open.</p>
  {/if}
 {/if}
 <div class="dialog-actions"><button type="button" class="button" disabled={busy} on:click={close}>Close</button></div>
</dialog>

<style>
 section { margin-block: 1rem; }
 .view-switch { margin-block: .5rem; }
 .work-group { border: 1px solid var(--line); border-radius: .75rem; margin-block: 1rem; }
 .work-set { padding: .85rem 1rem; background: #f4f6ef; }
 .work-set h3 { margin: 0 0 .4rem; overflow-wrap: anywhere; }
 .group-heading { position: relative; padding: .85rem 1rem; background: #f4f6ef; border-radius: .75rem .75rem 0 0; overflow-wrap: anywhere; }
 .group-heading h3, .group-heading p { margin: 0; }
 .group-heading p { margin-top: .4rem; }
 .root-details { margin-top: .25rem; }
 .task-list { padding: 0 1rem; }
 .main-enter .task-list { margin-inline-start: .85rem; border-inline-start: 2px solid var(--line); }
 .task-row:last-child { border-bottom: 0; }
 .task-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(6rem, .35fr) minmax(6rem, .35fr); gap: .75rem; border-bottom: 1px solid var(--line); padding: .75rem 0; align-items: start; overflow-wrap: anywhere; }
 .headings { font-weight: 650; }
 .task-name { position: relative; }
 .task-name > a { font-weight: 650; }
 small { display: block; margin-top: .25rem; }
 .effort-label { display: none; }
 .note-preview { display: none; position: absolute; z-index: 2; inset-inline-start: 0; top: 100%; width: min(22rem, 75vw); max-height: 20rem; overflow: auto; background: #fffefa; }
 .task-name:hover .note-preview, .task-name:focus-within .note-preview, .group-heading:hover .note-preview, .group-heading:focus-within .note-preview { display: block; }
 .note-preview :global(img) { max-width: 100%; }
 .dialog-actions { margin-top: .75rem; }
 @media (max-width: 980px) {
  .task-row { grid-template-columns: minmax(0, 1fr) auto; gap: .35rem .75rem; }
  .task-name { grid-column: 1; }
  .task-date { grid-column: 2; grid-row: 1; }
  .task-effort { grid-column: 1 / -1; }
  .effort-label { display: inline; font-weight: 600; }
  .headings { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); padding: 0; }
 }
 @media (hover: none) { .task-name:hover .note-preview, .task-name:focus-within .note-preview, .group-heading:hover .note-preview, .group-heading:focus-within .note-preview { display: none; } }
</style>
