<script lang="ts">
 import { useAutosave } from '../autosave';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import { saveWorkspace, type WorkCommit, type WorkspaceTree } from '../workspaces';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let commit: WorkCommit;
 export let initialMarkdown: string;
 export let reference: string;

 let markdown = initialMarkdown;
 let savedMarkdown = initialMarkdown;
 let preview = false;
 let saving = false;
 let error = '';

 $: dirty = markdown !== savedMarkdown;
 const autosave = useAutosave(() => markdown !== savedMarkdown, save);
 $: autosave.schedule(dirty, !!error);

 async function save() {
  const text = markdown;
  const updated = {
   ...tree,
   commits: tree.commits?.map(item => item.id === commit.id ? { ...item, storyMarkdown: text } : item)
  };

  saving = true;
  error = '';
  try {
   draft = await saveWorkspace(draft.title, updated, draft, draft.revision.document_id);
   tree = updated;
   savedMarkdown = text;
   return true;
  } catch (cause) {
   error = cause instanceof ApiError && cause.status === 409
    ? 'A newer workspace version was saved elsewhere. Your story edits are still here.'
    : message(cause);
   return false;
  } finally {
   saving = false;
  }
 }
</script>

<div class="row wrap between story-actions">
 <p class="fine" role="status">{saving ? 'Saving…' : error ? 'Changes could not be saved' : dirty ? 'Saving soon…' : 'Saved'}</p>
 {#if error}<button type="button" class="button" on:click={() => autosave.flush()}>Retry save</button>{/if}
</div>
{#if error}<p class="alert" role="alert">{error}</p>{/if}

<div class="story-layout">
 <div class="panel">
  <p id="story-help">Use the questions to get started, then replace them with your story.</p>
  <div class="row wrap story-views" role="group" aria-label="Story view">
   <button type="button" class="button" class:primary={!preview} aria-pressed={!preview} on:click={() => { preview = false; }}>Edit</button>
   <button type="button" class="button" class:primary={preview} aria-pressed={preview} on:click={() => { preview = true; }}>Preview</button>
  </div>
  {#if preview}
   <div class="invitation-body story-preview" role="region" aria-label="Story preview">
    {@html renderMarkdown(markdown)}
   </div>
  {:else}
   <label for="story">Story (Markdown)</label>
   <textarea id="story" aria-describedby="story-help" rows="22" bind:value={markdown}></textarea>
  {/if}
 </div>
 <aside class="panel commit-reference invitation-body" aria-labelledby="commit-reference-title">
  <h2 id="commit-reference-title">Saved commit</h2>
  {@html renderMarkdown(reference)}
 </aside>
</div>

<style>
 .story-actions, .story-views { margin-bottom: 1rem; }
 .story-actions p { margin: 0; }
 .story-layout { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start; gap: 1rem; }
 .commit-reference { overflow-wrap: anywhere; }
 .commit-reference h2 { margin-top: 0; }
 .commit-reference :global(img) { display: block; max-width: 100%; max-height: 14rem; object-fit: contain; border-radius: 6px; }
 .story-preview :global(img) { display: block; max-width: 100%; max-height: 32rem; object-fit: contain; border-radius: 6px; }
 textarea { font-family: ui-monospace, monospace; }
 @media (max-width: 720px) {
  .story-layout { grid-template-columns: minmax(0, 1fr); }
 }
</style>
