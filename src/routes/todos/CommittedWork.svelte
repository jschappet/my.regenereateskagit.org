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

<section aria-labelledby="todo-heading">
 <h1 id="todo-heading">Todo List</h1>
 {#if loading && !workSets.length}
  <p role="status">Loading committed work…</p>
 {:else if !workSets.length && !unavailable}
  <p class="panel">No open committed work in your <a class="text-link" href="/enter/">Idea Trees</a>.</p>
 {/if}
 {#if unavailable}
  <p class="alert" role="alert">Couldn’t load committed work from {unavailable} {unavailable === 1 ? 'workspace' : 'workspaces'}.</p>
 {/if}
 <div class="todo-cards">
  {#each workSets as { draft, entry, commit } (`${draft.revision.document_id}:${commit.id}`)}
   {@const estimate = commit.timing?.estimatedMinutes}
   {@const dueDate = commit.timing?.endDate}
   <a class="panel work-set" href={taskUrl(draft.revision.document_id, entry.id)}>
    <h2>{workSetName(commit, entry.interest)}</h2>
    <p class="workspace-name">{draft.title}</p>
    <div class="row wrap">
     <span>Estimated effort · {estimate == null ? 'Unspecified' : formatEffort(estimate)}</span>
     <span>Due · {#if dueDate}<time datetime={dueDate}>{dateLabel(dueDate)}</time>{:else}No date{/if}</span>
    </div>
   </a>
  {/each}
 </div>
</section>

<style>
 section { margin-block: 1rem; }
 h1 { margin: 0 0 1rem; }
 .todo-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: 1rem; }
 .work-set { display: flex; flex-direction: column; padding: 1.15rem; border-top: 3px solid var(--phase-accent); overflow-wrap: anywhere; }
 .work-set:hover { background: var(--phase-surface); }
 .work-set h2 { margin: 0; font-size: 1.35rem; }
 .workspace-name { margin: .35rem 0 .8rem; }
 .work-set .row { margin-top: auto; gap: .35rem .8rem; font-size: .85rem; }
</style>
