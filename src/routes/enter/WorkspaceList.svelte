<script lang="ts">
 import { onMount } from 'svelte';
 import { page } from '$app/stores';
 import { excerpt } from '$lib/journey.mjs';
 import type { Draft } from '$lib/types';
 import { message } from '$lib/workspace';
 import IdeaTreeIllustration from './IdeaTreeIllustration.svelte';
 import NewWorkspaceDialog from './NewWorkspaceDialog.svelte';
 import { displayPhotoUrl } from './photo-url';
 import { getVisibleEntries, ideaTreePhotos, listWorkspaces, readWorkspaceTree, workspaceUrl } from './workspaces';

 let newWorkspaceDialog: NewWorkspaceDialog;
 let workspaces: Draft[] = [];
 let loading = true;
 let listError = '';

 function cardDetails(draft: Draft) {
  let tags = draft.tag_names ?? draft.explicit_tags ?? [];
  let notes = '';
  let taskCount = 0;
  let completedCount = 0;
  try {
   const tree = readWorkspaceTree(draft);
   const entries = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
   const root = entries.find(entry => entry.parentId === null);
   const tasks = entries.filter(entry => entry.parentId !== null);
   taskCount = tasks.length;
   completedCount = tasks.filter(entry => entry.status === 'Completed').length;
   notes = root?.notes ?? '';
   tags = [...new Set([...tags, ...(root?.tags ?? [])])];
  } catch {
   // Older or unreadable trees can still display their draft metadata.
  }
  const description = excerpt(draft.description?.trim() || notes || draft.body_md, 140);
  return { tags, description, taskCount, completedCount };
 }

 async function load() {
  loading = true;
  listError = '';
  try {
   workspaces = await listWorkspaces();
  } catch (error) {
   listError = message(error);
  } finally {
   loading = false;
  }
 }
 onMount(() => { void load(); });

</script>

<svelte:head><title>Idea Trees</title></svelte:head>

<div class="idea-trees-page">
 <div class="workspace-actions">
  <h1>Idea Trees</h1>
  <button type="button" class="button primary" aria-haspopup="dialog" on:click={() => newWorkspaceDialog.open()}>New Workspace</button>
 </div>

 {#if loading}
  <p role="status">Loading Idea Trees…</p>
 {:else if listError}
  <p class="alert" role="alert">{listError}</p>
  <button type="button" class="button" on:click={load}>Try again</button>
 {:else if workspaces.length}
  <ul class="idea-cards">
   {#each workspaces as draft (draft.revision.document_id)}
    {@const cover = displayPhotoUrl(ideaTreePhotos(draft)[0] ?? '', $page.url.origin)}
    {@const details = cardDetails(draft)}
    <li>
     <a class="panel idea-card" href={workspaceUrl(draft.revision.document_id)}>
      <div class="card-cover">
       <IdeaTreeIllustration taskCount={details.taskCount} completedCount={details.completedCount} />
       {#if cover}
        {#key cover}<img src={cover} alt="" loading="lazy" on:error={(event) => { event.currentTarget.setAttribute("hidden", ""); }} />{/key}
       {/if}
      </div>
      <div class="idea-card-content">
       <h2>{draft.title}</h2>
       {#if details.description}<p class="card-description">{details.description}</p>{/if}
       {#if details.tags.length}
        <ul class="card-tags" aria-label="Tags">
         {#each details.tags as tag}<li>{tag}</li>{/each}
        </ul>
       {/if}
       <p class="card-progress">{details.taskCount} {details.taskCount === 1 ? 'task' : 'tasks'} · {details.completedCount} completed</p>
       <small>Saved {new Date(draft.revision.saved_at).toLocaleDateString()}</small>
      </div>
     </a>
    </li>
   {/each}
  </ul>
 {:else}
  <p>No Idea Trees yet.</p>
 {/if}
 <NewWorkspaceDialog bind:this={newWorkspaceDialog} />
</div>

<style>
 .idea-trees-page { width: min(100%, 66rem); margin: 0 auto; }
 .workspace-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.25rem; }
 h1, h2 { margin: 0; }
 .idea-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: 1rem; list-style: none; padding: 0; margin: 0; }
 .idea-cards li { min-width: 0; }
 .idea-card { display: flex; flex-direction: column; height: 100%; padding: 0; overflow: hidden; }
 .idea-card:hover { border-color: var(--phase-ink); background: var(--phase-surface); }
 .card-cover { position: relative; aspect-ratio: 16 / 9; }
 .card-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
 .card-progress { margin: .65rem 0 0; font-size: .9rem; font-weight: 650; color: var(--phase-ink); }
 .idea-card-content { padding: 1.15rem; }
 .idea-card h2 { overflow-wrap: anywhere; font-size: 1.4rem; }
 .card-description { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; overflow-wrap: anywhere; margin: .45rem 0 0; }
 .card-tags { display: flex; flex-wrap: wrap; gap: .3rem; list-style: none; padding: 0; margin: .55rem 0 0; }
 .card-tags li { border-radius: 999px; padding: .15rem .55rem; background: var(--phase-surface); color: var(--phase-ink); font-size: .85rem; overflow-wrap: anywhere; }
 .idea-card small { display: block; margin-top: .45rem; }
</style>
