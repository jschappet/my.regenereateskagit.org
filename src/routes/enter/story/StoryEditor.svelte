<script lang="ts">
 import { tick } from 'svelte';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import type { EnterLocation } from '$lib/enter-location.mjs';
 import StoryReference from './StoryReference.svelte';
 import { photoMarkdown, storyPrompts } from './story-template';
 import type { EnterPhoto } from '../sample-tree';
 import { useAutosave } from '../autosave';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import type { Draft } from '$lib/types';
 import { ApiError, message } from '$lib/workspace';
 import { saveWorkspace, type WorkCommit, type WorkspaceTree } from '../workspaces';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let commit: WorkCommit;
 export let initialMarkdown: string;
 export let origin: string;
 let editor: HTMLTextAreaElement | undefined;

 async function insertPhoto(photo: EnterPhoto) {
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
 let markdown = initialMarkdown;
 let location: EnterLocation = commit.storyLocation ?? startingEnter?.location ?? '';
 let tags = [...(commit.storyTags ?? startingEnter?.tags ?? [])];
 let savedStory = JSON.stringify({ storyMarkdown: markdown, storyLocation: location, storyTags: tags });
 let preview = false;
 let saving = false;
 let error = '';

 $: story = { storyMarkdown: markdown, storyLocation: location, storyTags: tags };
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
   <p id="story-help">Start with a moment you remember. Use a few concrete details to bring readers into it, then tell them what changed and why it mattered. Add a photo where it helps readers see what happened.</p>
   <ul>
    {#each storyPrompts as prompt}
     <li>{prompt}</li>
    {/each}
   </ul>
  </details>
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
   <textarea id="story" aria-describedby="story-help" rows="22" bind:this={editor} bind:value={markdown}></textarea>
  {/if}
  <section class="story-details" aria-label="Story location and tags">
   <h2>Location</h2>
   <EnterLocationWidget bind:location placeAddressOnMap />
   <h2>Tags</h2>
   <TagEditor bind:tags />
  </section>
 </div>
 <StoryReference {draft} {tree} {commit} {origin} {insertPhoto} />
</div>

<style>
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
