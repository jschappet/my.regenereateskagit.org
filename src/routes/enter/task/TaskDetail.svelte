<script lang="ts">
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { message } from '$lib/workspace';
 import { onMount } from 'svelte';
 import { openTaskNote, type TaskNote } from './task-notes';
 import EnterStatusBadge from '../EnterStatusBadge.svelte';
 import { workspaceUrl, workSetUrl } from '../workspaces';
 import TaskEffort from './TaskEffort.svelte';
 import TaskMarkdown from './TaskMarkdown.svelte';
 import { dateLabel, enterName, taskBody, taskPath, type Task } from './tasks';

 export let task: Task;
 const draft = task.draft;
 const body = taskBody(task.entry);
 let note: Promise<TaskNote> | undefined;
 onMount(() => { note = openTaskNote(task); });
 const workspaceId = draft.revision.document_id;
 const path = taskPath(task.entries, task.entry);
 const dueDate = task.work?.status !== 'done' ? task.work?.commit.timing?.endDate : undefined;
</script>

<header>
 <p class="fine"><a class="text-link" href={workspaceUrl(workspaceId)}>{draft.title}</a>{#each path as name} › {name}{/each}</p>
 <h1>{enterName(task.entry)}</h1>
 <div class="row wrap">
  <EnterStatusBadge status={task.entry.status} href={workSetUrl(workspaceId, task.work?.commit.id)} />
  {#if dueDate}<span>Due <time datetime={dueDate}>{dateLabel(dueDate)}</time></span>{/if}
 </div>
 {#if body.trim()}<div class="task-body invitation-body">{@html renderMarkdown(body)}</div>{/if}
</header>
<div class="task-columns">
 <section class="panel" aria-labelledby="task-notes">
  <h2 id="task-notes">Notes</h2>
  {#if note}
   {#await note}
    <p role="status">Loading private note…</p>
   {:then loaded}
    <TaskMarkdown label="Private notes" initial={loaded.initial} persist={loaded.save} />
   {:catch cause}
    <p class="alert" role="alert">{message(cause)}</p>
    <button type="button" class="button" on:click={() => { note = openTaskNote(task); }}>Try again</button>
   {/await}
  {/if}
 </section>
 <section class="panel" aria-labelledby="task-effort">
  <h2 id="task-effort">Record effort</h2>
  <TaskEffort {draft} entryId={task.entry.id} title={enterName(task.entry)} showHistory />
 </section>
</div>

<style>
 header { margin: 1rem 0; overflow-wrap: anywhere; }
 .task-body { margin-top: .75rem; }
 .task-body :global(img) { max-width: 100%; }
 h1 { margin: .4rem 0; }
 .task-columns { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: start; gap: 1rem; }
 @media (max-width: 700px) { .task-columns { grid-template-columns: minmax(0, 1fr); } }
</style>
