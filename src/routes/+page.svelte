<script lang="ts">
 import { isMapCopy } from '$lib/raft-flow.mjs';
 import { documentUrl } from '$lib/document-links.mjs';
 import { documents, loadingDocuments, session } from '$lib/workspace';
 import CollaboratingExperiments from '$lib/CollaboratingExperiments.svelte';
 import ExperimentMap from '$lib/ExperimentMap.svelte';
 import type { Draft } from '$lib/types';
 import { storyUrl } from './enter/task/tasks';
 import { hasStoryDraft, readWorkspaceTree, workspaceType, workSetName, workSetUrl } from './enter/workspaces';

 $: experiments = $documents.filter(document => document.doc_type === 'experiment' && !isMapCopy(document));
 $: owned = $documents.filter(document => document.submitted_by === $session.profile?.user?.id);
 $: workSets = owned.filter(document => document.doc_type === workspaceType).flatMap(workspaceItems);
 $: stories = [
  ...workSets.filter(item => item.hasStory),
  ...owned.filter(document => document.doc_type === 'story').map(document => ({
   id: document.revision.document_id,
   title: document.title,
   detail: '',
   href: documentUrl(document.revision.document_id, $documents),
   savedAt: document.revision.saved_at
  }))
 ].sort(byMostRecent);
 $: withoutStories = workSets.filter(item => !item.hasStory).sort(byMostRecent);

 function byMostRecent(a: { savedAt: string }, b: { savedAt: string }) {
  return b.savedAt.localeCompare(a.savedAt);
 }

 function workspaceItems(document: Draft) {
  try {
   const tree = readWorkspaceTree(document);
   const entries = new Map(tree.entries.map(entry => [entry.id, entry]));
   const workspace = document.revision.document_id;
   return (tree.commits ?? []).map(commit => {
    const entry = entries.get(commit.startingEnterId);
    const workTitle = workSetName(commit, entry?.interest || document.title);
    const heading = commit.storyMarkdown?.match(/^#\s+(.+)$/m)?.[1]?.trim();
    const hasStory = hasStoryDraft(commit);
    return {
     id: workspace + ':' + commit.id,
     title: heading || workTitle,
     detail: document.title === workTitle ? '' : document.title,
     hasStory,
     href: hasStory || !commit.results.length ? storyUrl(workspace, commit.id) : workSetUrl(workspace, commit.id),
     draftHref: !hasStory && commit.results.length ? storyUrl(workspace, commit.id) : undefined,
     savedAt: commit.savedAt || document.revision.saved_at
    };
   });
  } catch {
   return [];
  }
 }
</script>

<ExperimentMap {experiments}/>

<section aria-labelledby="stories-heading">
 <div class="section-heading"><h1 id="stories-heading">Your stories</h1></div>
 {#if $loadingDocuments && !stories.length}
  <p role="status">Loading stories…</p>
 {:else if stories.length}
  <ul class="panel home-list">
   {#each stories as story (story.id)}
    <li class="row wrap between">
     <a class="text-link" href={story.href}>{story.title}</a>
     {#if story.detail}<span class="fine">{story.detail}</span>{/if}
    </li>
   {/each}
  </ul>
 {:else}
  <p class="fine">You haven’t started any stories yet.</p>
 {/if}
</section>

<section aria-labelledby="work-sets-heading">
 <div class="section-heading"><h2 id="work-sets-heading">Work sets without stories</h2></div>
 {#if $loadingDocuments && !withoutStories.length}
  <p role="status">Loading work sets…</p>
 {:else if withoutStories.length}
  <ul class="panel home-list">
   {#each withoutStories as workSet (workSet.id)}
    <li class="row wrap between">
     <div>
      {#if workSet.draftHref}<a class="text-link" href={workSet.href}>{workSet.title}</a>
      {:else}<strong>{workSet.title}</strong>{/if}
      {#if workSet.detail}<div class="fine">{workSet.detail}</div>{/if}
     </div>
     <a class="button small" href={workSet.draftHref ?? workSet.href} aria-label={`Draft story for ${workSet.title}`}>Draft story</a>
    </li>
   {/each}
  </ul>
 {:else}
  <p class="fine">No work sets are waiting for a story.</p>
 {/if}
</section>

<CollaboratingExperiments/>

<style>
 .home-list { list-style: none; margin: 0 0 1.5rem; }
 .home-list li { padding-block: .55rem; overflow-wrap: anywhere; }
 .home-list li + li { border-top: 1px solid var(--line); }
</style>
