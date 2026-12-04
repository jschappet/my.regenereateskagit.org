<script lang="ts">
 import type { Draft } from '$lib/types';
 import EnterStatusBadge from '../enter/EnterStatusBadge.svelte';
 import { openCommittedEnters } from '../enter/entry-status';
 import { getVisibleEntries, readWorkspaceTree, workspaceType, workspaceUrl, workSetUrl } from '../enter/workspaces';

 export let documents: Draft[];
 export let loading: boolean;
 export let userId: number | undefined;

 $: ({ groups, unavailable } = collectWork(documents, userId));

 function collectWork(drafts: Draft[], ownerId: number | undefined) {
  const groups: { draft: Draft; work: ReturnType<typeof openCommittedEnters> }[] = [];
  let unavailable = 0;
  for (const draft of drafts) {
   if (ownerId === undefined || draft.submitted_by !== ownerId || draft.doc_type !== workspaceType) continue;
   try {
    const tree = readWorkspaceTree(draft);
    const work = openCommittedEnters(getVisibleEntries(tree.entries, new Set(tree.trashedIds)), tree.commits);
    if (work.length) groups.push({ draft, work });
   } catch {
    unavailable += 1;
   }
  }
  groups.sort((a, b) => a.draft.title.localeCompare(b.draft.title));
  return { groups, unavailable };
 }

 const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
 function dateLabel(value: string) {
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : value;
 }
</script>

<section aria-labelledby="committed-heading">
 <h2 id="committed-heading">Committed work</h2>
 {#if loading && !groups.length}
  <p role="status">Loading committed work…</p>
 {:else if !groups.length && !unavailable}
  <p class="panel">No open committed work in your <a class="text-link" href="/enter/">Enter Workspaces</a>.</p>
 {/if}
 {#if unavailable}
  <p class="alert" role="alert">Couldn’t load committed work from {unavailable} {unavailable === 1 ? 'workspace' : 'workspaces'}.</p>
 {/if}
 {#each groups as { draft, work } (draft.revision.document_id)}
  {@const workspaceId = draft.revision.document_id}
  <section class="panel workspace">
   <h3><a class="text-link" href={workspaceUrl(workspaceId)}>{draft.title}</a></h3>
   <ul>
    {#each work as { entry, commit, status, blockers } (entry.id)}
     {@const href = status === 'done' ? workspaceUrl(workspaceId) : workSetUrl(workspaceId, commit.id)}
     <li>
      <div class="task">
       <a class="text-link" {href}>{entry.interest.trim() || 'Untitled Enter'}</a>
       {#if status === 'postponed'}
        <span class="fine">Postponed</span>
       {:else}
        <EnterStatusBadge status={entry.status} {href} />
       {/if}
      </div>
      {#if blockers.length}
       <small>Waiting on {blockers.map(task => task.interest.trim() || 'Untitled Enter').join(', ')}</small>
      {/if}
      {#if status !== 'done' && commit.timing?.endDate}
       <small>Work set end date <time datetime={commit.timing.endDate}>{dateLabel(commit.timing.endDate)}</time></small>
      {/if}
     </li>
    {/each}
   </ul>
  </section>
 {/each}
</section>

<style>
 section { margin-block: 1rem; }
 h3 { margin: 0; }
 ul { padding: 0; margin: .5rem 0 0; list-style: none; }
 li { padding-block: .65rem; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
 li:last-child { padding-bottom: 0; }
 .task { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .65rem; }
 small { display: block; margin-top: .25rem; }
</style>
