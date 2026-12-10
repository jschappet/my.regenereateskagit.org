<script lang="ts">
 import type { Entry } from '../enter/sample-tree';
 import type { Draft } from '$lib/types';
 import { openCommittedEnters } from '../enter/entry-status';
 import { getVisibleEntries, readWorkspaceTree, workspaceType, workSetName, type WorkCommit } from '../enter/workspaces';
 import { formatEffort } from '../enter/task/effort';
 import { dateLabel, enterName, taskUrl } from '../enter/task/tasks';

 export let documents: Draft[];
 export let loading: boolean;
 export let userId: number | undefined;

 type WorkSetSummary = { draft: Draft; entry: Entry; commit: WorkCommit };
 $: ({ workSets, unavailable } = collectWork(documents, userId));

 function collectWork(drafts: Draft[], ownerId: number | undefined) {
  const workSets: WorkSetSummary[] = [];
  let unavailable = 0;
  for (const draft of drafts) {
   if (ownerId === undefined || draft.submitted_by !== ownerId || draft.doc_type !== workspaceType) continue;
   try {
    const tree = readWorkspaceTree(draft);
    const entries = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    const openWork = openCommittedEnters(entries, tree.commits);
    for (const commit of new Set(openWork.map(work => work.commit))) {
     const entry = byId.get(commit.startingEnterId);
     if (entry) workSets.push({ draft, entry, commit });
    }
   } catch { unavailable += 1; }
  }
  workSets.sort((a, b) => (a.commit.timing?.endDate || '9999').localeCompare(b.commit.timing?.endDate || '9999')
   || enterName(a.entry).localeCompare(enterName(b.entry)));
  return { workSets, unavailable };
 }

</script>

<section aria-label="Committed work">
 {#if loading && !workSets.length}
  <p role="status">Loading committed work…</p>
 {:else if !workSets.length && !unavailable}
  <p class="panel">No open committed work in your <a class="text-link" href="/enter/">Enter Workspaces</a>.</p>
 {/if}
 {#if unavailable}
  <p class="alert" role="alert">Couldn’t load committed work from {unavailable} {unavailable === 1 ? 'workspace' : 'workspaces'}.</p>
 {/if}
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
</section>

<style>
 section { margin-block: 1rem; }
 .work-group { border: 1px solid var(--line); border-radius: .75rem; margin-block: 1rem; }
 .work-set { padding: .85rem 1rem; background: #f4f6ef; }
 .work-set h3 { margin: 0 0 .4rem; overflow-wrap: anywhere; }
 .work-set h3 .text-link { font-size: 1.25rem; }
</style>
