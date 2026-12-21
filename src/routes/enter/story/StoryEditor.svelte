<script lang="ts">
 import {storyFields, storyReady} from '$lib/story-title.mjs';
 import { goto } from '$app/navigation';
 import { mapKey } from '$lib/raft-flow.mjs';
 import { onMount, tick } from 'svelte';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import { locationLabel, type EnterLocation } from '$lib/enter-location.mjs';
 import { storyLocationRequest, type StoryPrecision } from '$lib/story-location.mjs';
 import StoryReference from './StoryReference.svelte';
 import { photoMarkdown, storyPrompts } from './story-template';
 import type { EnterPhoto } from '../sample-tree';
 import { useAutosave } from '../autosave';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import type { Draft } from '$lib/types';
 import { api, ApiError, documents, loadDocument, message, saveDocument, stableDocumentId, upsert } from '$lib/workspace';
 import { saveWorkspace, type WorkCommit, type WorkspaceTree } from '../workspaces';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let commit: WorkCommit;
 export let origin: string;
 let titleInput: HTMLInputElement;
 let editor: HTMLTextAreaElement | undefined;
 let publishDialog: HTMLDialogElement;
 let publishing = false;
 let publishError = '';
 $: locationRequest = storyLocationRequest(location, precision);
 const publicationKey = mapKey('enter-' + draft.revision.document_id + '-' + commit.id);
 $: publication = $documents.find(item => item.meta?.experiment_id === publicationKey);
 onMount(() => {
  void stableDocumentId(publicationKey).then(loadDocument).catch(() => {
   // The submission path checks the server again before creating a copy.
  });
 });
 $: canSubmit = !publication || ['draft', 'changes_requested'].includes(publication.status);
 function openPublish() {
  publishError = '';
  if (ready) publishDialog.showModal();
 }

 async function submitStory() {
  if (publishing || !ready || !locationRequest) return;
  const request = locationRequest;
  publishing = true;
  publishError = '';
  let current: Draft | undefined;
  try {
   if (!await autosave.flush()) return;
   await api.call('experiment_workspace_ready');
   const id = await stableDocumentId(publicationKey);
   try {
    current = await loadDocument(id);
   } catch (cause) {
    if (!(cause instanceof ApiError) || cause.status !== 404) throw cause;
   }
   if (!current || ['draft', 'changes_requested'].includes(current.status)) {
    const copy = await saveDocument({
     doc_type: 'experiment', title: title.trim(), body_md: '', tags: JSON.stringify(tags),
     meta: {
      journey_version: 1, experiment_id: publicationKey, experiment_status: 'completed',
      story_markdown: markdown.trim(), private_story_location: request
     }
    }, current ?? null, id);
    const submitted = await api.call<Draft>('content_submit', { id: copy.id }, {});
    if (submitted) upsert(submitted);
    else await loadDocument(id);
   } else if (!['submitted', 'approved', 'deployed'].includes(current.status)) {
    throw new Error('This story can’t be submitted in its current review status.');
   }
   publishDialog.close();
   await goto('/enter/story/thanks/');
  } catch (cause) {
   publishError = message(cause);
  } finally {
   publishing = false;
  }
 }

 async function insertPhoto(photo: EnterPhoto) {
  if (!title.trim()) { titleInput.focus(); titleInput.reportValidity(); return; }
  const position = !preview && editor ? editor.selectionEnd : markdown.length;
  const block = photoMarkdown(photo);
  const before = markdown.slice(0, position);
  const after = markdown.slice(position);
  const prefix = before ? '\n\n' : '';
  markdown = before + prefix + block + '\n\n' + after;
  preview = false;
  await tick();
  editor?.focus();
  const cursor = position + prefix.length + block.length + 2;
  editor?.setSelectionRange(cursor, cursor);
 }

 const startingEnter = tree.entries.find(entry => entry.id === commit.startingEnterId);
 const initial = storyFields(commit);
 let title = initial.title;
 let markdown = initial.body;
 $: ready = storyReady(title, markdown);
 let location: EnterLocation = commit.storyLocation ?? startingEnter?.location ?? '';
 let precision: StoryPrecision = commit.storyPrecision ?? 'area';
 let tags = [...(commit.storyTags ?? startingEnter?.tags ?? [])];
 let savedStory = JSON.stringify({ storyTitle: title.trim(), storyMarkdown: markdown, storyLocation: location, storyPrecision: precision, storyTags: tags });
 let preview = false;
 let saving = false;
 let error = '';

 $: story = { storyTitle: title.trim(), storyMarkdown: markdown, storyLocation: location, storyPrecision: precision, storyTags: tags };
 $: snapshot = JSON.stringify(story);
 $: dirty = snapshot !== savedStory;
 const autosave = useAutosave(() => snapshot !== savedStory, save);
 $: autosave.schedule(dirty, !!error);

 async function save() {
  const submitted = snapshot;
  const updated = {
   ...tree,
   commits: tree.commits?.map(item => item.id === commit.id ? { ...item, ...story } : item)
  };

  saving = true;
  error = '';
  try {
   draft = await saveWorkspace(draft.title, updated, draft, draft.revision.document_id);
   tree = updated;
   savedStory = submitted;
   await tick();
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
  <details class="story-guide" open>
   <summary>How to write your story</summary>
   <p id="story-help">All your work so far is at the bottom of the page in case you need it. Start with a moment you remember. Use a few concrete details to bring readers into it, then tell them what changed and why it mattered. Add a photo where it helps readers see what happened.</p>
   <ul>
    {#each storyPrompts as prompt}
     <li>{prompt}</li>
    {/each}
   </ul>
  </details>
  <label for="story-title">Story title (required)</label>
  <input id="story-title" required pattern=".*\S.*" bind:this={titleInput} bind:value={title} aria-describedby="title-help" />
  <p id="title-help" class="fine">{title.trim() ? 'This title will appear on the map.' : 'Enter a title to write your story or insert photos.'}</p>
  <div class="row wrap story-views" role="group" aria-label="Story view">
   <button type="button" class="button" class:primary={!preview} aria-pressed={!preview} on:click={() => { preview = false; }}>Edit</button>
   <button type="button" class="button" class:primary={preview} aria-pressed={preview} on:click={() => { preview = true; }}>Preview</button>
  </div>
  {#if preview}
   <div class="invitation-body story-preview" role="region" aria-label="Story preview">
    {#if title.trim()}<h2>{title.trim()}</h2>{/if}
    {@html renderMarkdown(markdown)}
   </div>
  {:else}
   <label for="story">Story (Markdown)</label>
   <textarea id="story" readonly={!title.trim()} aria-describedby="story-help title-help" rows="22" bind:this={editor} bind:value={markdown}></textarea>
  {/if}
  <section class="story-details" aria-label="Story location and tags">
   <h2>Location</h2>
   <EnterLocationWidget bind:location namedOnly />
   <label>Public map precision
    <select bind:value={precision}>
     <option value="area">Approximate area</option>
     <option value="nearby">Nearby intersection</option>
     <option value="exact">Exact location</option>
    </select>
   </label>
   <h2>Tags</h2>
   <TagEditor bind:tags />
   <div class="row wrap story-publish" aria-label="Publish story">
    {#if canSubmit}
     {#if publication?.status === 'changes_requested' && typeof publication.review_notes === 'string' && publication.review_notes.trim()}
      <p><strong>Changes requested</strong> {publication.review_notes}</p>
     {/if}
     <button type="button" class="button primary" aria-haspopup="dialog" disabled={!ready || publishing} on:click={openPublish}>Publish</button>
    {:else}
     <p role="status">{publication?.status === 'deployed' ? 'Published' : publication?.status === 'rejected' ? 'Publication declined' : 'Submitted for map review'}</p>
    {/if}
   </div>
  </section>
 </div>
 <StoryReference {draft} {tree} {commit} {origin} {insertPhoto} />
</div>

<dialog class="modal" bind:this={publishDialog} aria-labelledby="publish-heading" on:cancel={event => { if (publishing) event.preventDefault(); }}>
 <form on:submit|preventDefault={submitStory}>
  <h2 id="publish-heading">Publish “{title.trim()}”</h2>
  <p>Submit your story and tags for review. A reviewer will verify the location before it appears on the map.</p>
  {#if locationRequest}
   <p><strong>Location for review</strong> {locationLabel(location)}</p>
   <p><strong>Public map precision</strong> {precision === 'area' ? 'Approximate area' : precision === 'nearby' ? 'Nearby intersection' : 'Exact location'}</p>
  {:else}
   <p>Add a street address or cross streets in the story’s Location section.</p>
  {/if}
  {#if publishError || error}<p class="alert" role="alert">{publishError || error}</p>{/if}
  <div class="row wrap">
   <button class="button primary" disabled={publishing || !ready || !locationRequest}>{publishing ? 'Submitting…' : 'Submit for review'}</button>
   <button type="button" class="button" disabled={publishing} on:click={() => publishDialog.close()}>Cancel</button>
  </div>
 </form>
</dialog>

<style>
 dialog { max-height: calc(100dvh - 2rem); overflow: auto; }
 dialog .row { margin-top: 1rem; }
 .story-publish { margin-top: 1rem; }
 .story-actions, .story-views { margin-bottom: 1rem; }
 .story-actions p { margin: 0; }
 .story-layout { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); align-items: start; gap: 1rem; }
 .story-details { border-top: 1px solid var(--line); margin-top: 1rem; padding-top: 1rem; }
 .story-details h2 { font-size: 1rem; margin: 0 0 .5rem; }
 .story-details h2:not(:first-child) { margin-top: 1rem; }
 .story-guide { margin-bottom: 1rem; }
 .story-guide summary { cursor: pointer; font-weight: 650; }
 .story-guide li + li { margin-top: .25rem; }
 .story-preview :global(img) { display: block; max-width: 100%; max-height: 32rem; object-fit: contain; border-radius: 6px; }
 textarea { font-family: ui-monospace, monospace; }
 @media (max-width: 720px) {
  .story-layout { grid-template-columns: minmax(0, 1fr); }
 }
</style>
