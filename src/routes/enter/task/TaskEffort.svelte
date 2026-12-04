<script lang="ts">
 import { onMount } from 'svelte';
 import type { Draft, Graph, WorkEvent } from '$lib/types';
 import { ApiError, api, graph, message } from '$lib/workspace';
 import { washingtonDate } from '$lib/timesheet.mjs';
 import { effortEventKey, effortMinutes, formatEffort, taskEffortKey } from './effort';
 import { dateLabel } from './tasks';

 export let draft: Draft;
 export let entryId: number;
 export let title: string;
 export let showHistory = false;
 export let onRecorded: () => void = () => {};
 const today = washingtonDate();
 let date = today;
 let minutes: number | undefined;
 let summary = '';
 export let busy = false;
 let error = '';
 let historyError = '';
 let loading = showHistory;
 let confirmation = '';
 let events: WorkEvent[] = [];
 let pending: { key: string; id: string } | undefined;

 $: key = taskEffortKey(draft.revision.document_id, entryId);
 $: entries = events.filter(event => effortEventKey(event) === key)
  .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
 $: total = entries.reduce((sum, event) => sum + effortMinutes(event), 0);

 onMount(() => { if (showHistory) void loadHistory(); });

 async function loadHistory() {
  loading = true;
  historyError = '';
  try {
   const list = await readWork();
   if (!list) throw new Error('Could not load ledger entries.');
   events = [...list, ...events.filter(event => !list.some(item => item.id === event.id))];
  } catch (cause) { historyError = message(cause); }
  finally { loading = false; }
 }

 async function readWork() {
  try {
   return await api.call<WorkEvent[]>('content_work', {id: draft.id});
  } catch (cause) {
   if (!(cause instanceof ApiError) || cause.status !== 405) throw cause;
   // Older Heron versions register GET and POST as separate resources for this path.
   const ledger = await api.call<Graph>('content_graph');
   return ledger?.work.filter(event => event.to_entity === draft.revision.document_id);
  }
 }

 async function record() {
  if (busy || !minutes || !Number.isSafeInteger(minutes) || minutes < 1 || minutes > 1440 || !date || date > today) return;
  const payload = {
   revision_id: draft.revision.revision_id,
   occurred_at: date + 'T20:00:00Z',
   description: summary.trim() || title,
   hours: minutes / 60,
   activity: 'enter_effort',
   details: {enter_id: entryId, duration_minutes: minutes}
  };
  const key = JSON.stringify(payload);
  if (pending?.key !== key) pending = {key, id: crypto.randomUUID()};
  busy = true;
  error = '';
  confirmation = '';
  try {
   const saved = await api.call<WorkEvent>('content_record_work', {id: draft.id}, {...payload, event_id: pending.id});
   if (!saved) throw new Error('Heron did not confirm the entry. Retry to check whether it was saved.');
   events = [saved, ...events.filter(event => event.id !== saved.id)];
   graph.update(current => ({...current, work: [...current.work.filter(event => event.id !== saved.id), saved]}));
   pending = undefined;
   minutes = undefined;
   summary = '';
   confirmation = 'Effort recorded.';
   onRecorded();
  } catch (cause) { error = message(cause); }
  finally { busy = false; }
 }
</script>

<form on:submit|preventDefault={record}>
 <div class="fields">
  <label>Work date <input type="date" bind:value={date} max={today} required disabled={busy} /></label>
  <label>Minutes <input type="number" bind:value={minutes} min="1" max="1440" step="1" required disabled={busy} /></label>
 </div>
 <label>Work summary <span class="fine">(optional)</span><input bind:value={summary} disabled={busy} /></label>
 <button type="submit" class="button primary" disabled={busy}>{busy ? 'Recording…' : 'Record to ledger'}</button>
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
 {#if confirmation}<p role="status">{confirmation}</p>{/if}
</form>

{#if showHistory}
 <section class="effort-history">
  <h3>Effort so far</h3>
  {#if loading}
   <p role="status">Loading ledger entries…</p>
  {:else if historyError}
   <p class="alert" role="alert">{historyError}</p>
   <button type="button" class="button" on:click={loadHistory}>Try again</button>
  {:else if entries.length}
   <p><strong>{formatEffort(total)}</strong> · {entries.length} {entries.length === 1 ? 'entry' : 'entries'}</p>
   <ul>
    {#each entries as event (event.id)}
     <li><div class="row between wrap"><time datetime={event.timestamp.slice(0, 10)}>{dateLabel(event.timestamp.slice(0, 10))}</time><span>{formatEffort(effortMinutes(event))}</span></div>
      {#if event.notes}<p>{event.notes}</p>{/if}
     </li>
    {/each}
   </ul>
  {:else}
   <p class="fine">No effort recorded yet.</p>
  {/if}
 </section>
{/if}

<style>
 .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: .5rem; }
 .effort-history { margin-top: 1.25rem; border-top: 1px solid var(--line); padding-top: .75rem; }
 ul { padding: 0; }
 li { list-style: none; border-top: 1px solid var(--line); padding: .5rem 0; overflow-wrap: anywhere; }
 li p { margin: .2rem 0 0; }
</style>
