<script lang="ts">
 import { tick } from 'svelte';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import { message } from '$lib/workspace';
 import type { Entry } from '../sample-tree';
 import { canComplete, enterStatuses, getBranch, type EnterStatus } from '../entry-status';
 import TaskNotes from './TaskNotes.svelte';
 import EnterStatusBadge from '../EnterStatusBadge.svelte';
 import { workSetUrl } from '../workspaces';
 import { dateLabel, editTask, enterName, taskBody, taskPath, type Task } from './tasks';

 export let task: Task;
 let editDialog: HTMLDialogElement;
 let editing: Entry | undefined;
 let saving = false;
 let error = '';
 const primaryFilters = ['In Progress', 'Completed'] as const;
 let statusFilter: EnterStatus | 'All' = 'In Progress';

 $: draft = task.draft;
 $: body = taskBody(task.entry);
 $: subtasks = getBranch(task.entries, task.entry.id).filter(entry => entry.id !== task.entry.id);
 $: filters = [...primaryFilters, ...enterStatuses.filter(status =>
  status !== 'In Progress' && status !== 'Completed' && subtasks.some(entry => entry.status === status)), 'All' as const];
 $: hasMatchingSubtasks = subtasks.some(entry => statusFilter === 'All' || entry.status === statusFilter);
 $: workspaceId = draft.revision.document_id;
 $: path = taskPath(task.entries, task.entry);
 $: dueDate = task.work?.status !== 'done' ? task.work?.commit.timing?.endDate : undefined;
 $: canMarkComplete = canComplete(task.entries, task.entry.id);

 async function openEditor() {
  editing = { ...task.entry, tags: [...task.entry.tags] };
  error = '';
  await tick();
  editDialog.showModal();
 }

 async function saveEdit() {
  if (!editing || saving) return;
  saving = true;
  error = '';
  try {
   task = await editTask(task, { ...editing, interest: editing.interest.trim() });
   editDialog.close();
  } catch (cause) {
   error = message(cause);
  } finally {
   saving = false;
  }
 }
</script>

<header>
 <div class="row wrap between">
  <p class="fine">{draft.title}{#each path as name} › {name}{/each}</p>
  <button type="button" class="button small" aria-haspopup="dialog" on:click={openEditor}>Edit Enter</button>
 </div>
 <h1>{enterName(task.entry)}</h1>
 <div class="row wrap">
  <EnterStatusBadge status={task.entry.status} href={workSetUrl(workspaceId, task.work?.commit.id)} />
  {#if dueDate}<span>Due <time datetime={dueDate}>{dateLabel(dueDate)}</time></span>{/if}
 </div>
 {#if body.trim()}<div class="task-body invitation-body">{@html renderMarkdown(body)}</div>{/if}
</header>
{#if subtasks.length}
 <section class="subtasks" aria-labelledby="subtasks">
  <h2 id="subtasks">Subtasks</h2>
  <div class="row wrap" role="group" aria-label="Filter subtasks by status">
   {#each filters as status (status)}
    <button type="button" class="button small" class:primary={statusFilter === status} aria-pressed={statusFilter === status} on:click={() => { statusFilter = status; }}>{status}</button>
   {/each}
  </div>
  {#if !hasMatchingSubtasks}<p class="fine" role="status">No subtasks with this status.</p>{/if}
  {#each subtasks as entry (entry.id)}
   <article class="panel subtask" hidden={statusFilter !== 'All' && entry.status !== statusFilter}>
    <div class="row wrap between">
     <h3>{enterName(entry)}</h3>
     <EnterStatusBadge status={entry.status} />
    </div>
    <TaskNotes {task} {entry} />
   </article>
  {/each}
 </section>
{/if}

<dialog class="modal" bind:this={editDialog} aria-labelledby="edit-task-heading" on:close={() => { editing = undefined; }} on:cancel={event => { if (saving) event.preventDefault(); }}>
 <h2 id="edit-task-heading">Edit Enter</h2>
 {#if editing}
  <form on:submit|preventDefault={saveEdit}>
   <fieldset disabled={saving}>
    <label>Enter name <input bind:value={editing.interest} required /></label>
    <label>Status
     <select bind:value={editing.status}>
      {#each enterStatuses as status}<option value={status} disabled={status === 'Completed' && !canMarkComplete}>{status}</option>{/each}
     </select>
    </label>
    {#if !canMarkComplete}<p class="fine">Complete all subtasks before marking this Enter Completed.</p>{/if}
    <TagEditor bind:tags={editing.tags} />
    <p>Location</p>
    <EnterLocationWidget bind:location={editing.location} />
    <label>Notes <textarea rows="3" bind:value={editing.notes}></textarea></label>
   </fieldset>
   {#if error}<p class="alert" role="alert">{error}</p>{/if}
   <div class="row wrap">
    <button type="submit" class="button primary" disabled={saving || !editing.interest.trim()}>{saving ? 'Saving…' : 'Save'}</button>
    <button type="button" class="button" disabled={saving} on:click={() => editDialog.close()}>Cancel</button>
   </div>
  </form>
 {/if}
</dialog>

<style>
 header { margin: 1rem 0; overflow-wrap: anywhere; }
 .task-body { margin-top: .75rem; }
 .task-body :global(img) { max-width: 100%; }
 fieldset { border: 0; margin: 0 0 .75rem; padding: 0; min-inline-size: 0; }
 h1 { margin: .4rem 0; }
 .subtasks { margin-top: 1.25rem; }
 .subtask { margin-block: .75rem; overflow-wrap: anywhere; }
 .subtask h3 { margin: 0; }
</style>
