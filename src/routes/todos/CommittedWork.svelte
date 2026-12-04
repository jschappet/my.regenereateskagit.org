<script lang="ts">
 import type { Draft } from '$lib/types';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { graph, message, notify, workspaceError } from '$lib/workspace';
 import { washingtonDate } from '$lib/timesheet.mjs';
 import { openCommittedEnters } from '../enter/entry-status';
 import { getVisibleEntries, readWorkspaceTree, workspaceType } from '../enter/workspaces';
 import { effortTotals, formatEffort, taskEffortKey } from '../enter/task/effort';
 import TaskEffort from '../enter/task/TaskEffort.svelte';
 import TaskMarkdown from '../enter/task/TaskMarkdown.svelte';
 import { completeTask, dateLabel, enterName, loadTask, saveTaskStory, taskPath, taskUrl, type Task } from '../enter/task/tasks';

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

 $: ({ rows, unavailable } = collectWork(documents, userId));
 $: totals = effortTotals($graph.work);
 $: notes = taskNoteDrafts(documents, userId);

 function collectWork(drafts: Draft[], ownerId: number | undefined) {
  const rows: (ReturnType<typeof openCommittedEnters>[number] & { draft: Draft; path: string; dueDate?: string })[] = [];
  let unavailable = 0;
  for (const draft of drafts) {
   if (ownerId === undefined || draft.submitted_by !== ownerId || draft.doc_type !== workspaceType) continue;
   try {
    const tree = readWorkspaceTree(draft);
    const entries = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
    for (const work of openCommittedEnters(entries, tree.commits)) {
     rows.push({
      ...work, draft, path: [draft.title, ...taskPath(entries, work.entry)].join(' › '),
      dueDate: work.status === 'done' ? undefined : work.commit.timing?.endDate || undefined
     });
    }
   } catch { unavailable += 1; }
  }
  rows.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
   || a.path.localeCompare(b.path) || enterName(a.entry).localeCompare(enterName(b.entry)));
  return { rows, unavailable };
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

<section aria-labelledby="committed-heading">
 <h2 id="committed-heading">Committed work</h2>
 {#if loading && !rows.length}
  <p role="status">Loading committed work…</p>
 {:else if !rows.length && !unavailable}
  <p class="panel">No open committed work in your <a class="text-link" href="/enter/">Enter Workspaces</a>.</p>
 {/if}
 {#if unavailable}
  <p class="alert" role="alert">Couldn’t load committed work from {unavailable} {unavailable === 1 ? 'workspace' : 'workspaces'}.</p>
 {/if}
 {#if rows.length}
  <div class="task-list" role="table" aria-label="Open committed work">
   <div class="task-row headings" role="row">
    <span role="columnheader">Title</span><span role="columnheader">Path</span><span role="columnheader">Due date</span><span role="columnheader">Effort so far</span><span role="columnheader">Actions</span>
   </div>
   {#each rows as { draft, entry, path, dueDate, status, blockers } (`${draft.revision.document_id}:${entry.id}`)}
    {@const workspaceId = draft.revision.document_id}
    {@const privateNote = notes.get(taskNoteKey(workspaceId, entry.id))?.body_md}
    <div class="task-row" role="row">
     <div class="task-name" role="cell">
      <a class="text-link" href={taskUrl(workspaceId, entry.id)}>{enterName(entry)}</a>
      {#if status === 'postponed'}<small>Postponed</small>{/if}
      {#if blockers.length}<small>Waiting on {blockers.map(enterName).join(', ')}</small>{/if}
      {#if privateNote?.trim()}
       <div class="note-preview panel invitation-body">
        <strong>Private notes</strong>
        {@html renderMarkdown(privateNote)}
       </div>
      {/if}
     </div>
     <div class="task-path" role="cell">{path}</div>
     <div class="task-date" role="cell">{#if dueDate}<time datetime={dueDate}>{dateLabel(dueDate)}</time>{:else}No date{/if}</div>
     <div class="task-effort" role="cell">
      <span class="effort-label">Effort so far </span>
      {#if loading || $workspaceError}—{:else}{formatEffort(totals.get(taskEffortKey(workspaceId, entry.id)) ?? 0)}{/if}
     </div>
     <div class="row wrap task-actions" role="cell">
      {#each actions as option}
       <button type="button" class="button small" aria-haspopup="dialog" aria-label={`${option} for ${enterName(entry)}`} on:click={() => open(option, workspaceId, entry.id)}>{option}</button>
      {/each}
     </div>
    </div>
   {/each}
  </div>
 {/if}
</section>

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
 .task-row { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(5rem, .55fr) minmax(5rem, .55fr) minmax(0, 1.45fr); gap: .75rem; border-bottom: 1px solid var(--line); padding: .75rem 0; align-items: start; overflow-wrap: anywhere; }
 .headings { font-weight: 650; }
 .task-name { position: relative; }
 .task-name > a { font-weight: 650; }
 small { display: block; margin-top: .25rem; }
 .effort-label { display: none; }
 .task-actions { gap: .3rem; }
 .note-preview { display: none; position: absolute; z-index: 2; inset-inline-start: 0; top: 100%; width: min(22rem, 75vw); max-height: 20rem; overflow: auto; background: #fffefa; }
 .task-name:hover .note-preview, .task-name:focus-within .note-preview { display: block; }
 .note-preview :global(img) { max-width: 100%; }
 .dialog-actions { margin-top: .75rem; }
 @media (max-width: 980px) {
  .task-row { grid-template-columns: minmax(0, 1fr) auto; gap: .35rem .75rem; }
  .task-name { grid-column: 1; }
  .task-date { grid-column: 2; grid-row: 1; }
  .task-path, .task-effort, .task-actions { grid-column: 1 / -1; }
  .effort-label { display: inline; font-weight: 600; }
  .headings { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); padding: 0; }
 }
 @media (hover: none) { .task-name:hover .note-preview, .task-name:focus-within .note-preview { display: none; } }
</style>
