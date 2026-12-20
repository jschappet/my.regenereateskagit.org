<script lang="ts">
 import { locationLabel } from '$lib/enter-location.mjs';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { message } from '$lib/workspace';
 import type { Draft } from '$lib/types';
 import { getBranch } from '../entry-status';
 import { getVisibleEntries, workSetName, type WorkCommit, type WorkspaceTree } from '../workspaces';
 import EnterStatusBadge from '../EnterStatusBadge.svelte';
 import type { EnterPhoto, Entry } from '../sample-tree';
 import { dateLabel, enterName, taskBody } from '../task/tasks';
 import { openTaskNote } from '../task/task-notes';
 import { prompts } from '../reflections';
 import { storyPhotos } from './story-template';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let commit: WorkCommit;
 export let origin: string;
 export let insertPhoto: (photo: EnterPhoto) => void;

 const branchEntries = getBranch(getVisibleEntries(tree.entries, new Set(tree.trashedIds)), commit.startingEnterId);
 const byId = new Map(branchEntries.map(entry => [entry.id, entry]));
 const results = new Map(commit.results.map(result => [result.entryId, result]));
 const included = new Set([commit.startingEnterId]);
 for (const id of results.keys()) {
  let entry = byId.get(id);
  while (entry && !included.has(entry.id)) {
   included.add(entry.id);
   entry = entry.parentId === null ? undefined : byId.get(entry.parentId);
  }
 }
 const entries = results.size ? branchEntries.filter(entry => included.has(entry.id)) : branchEntries;
 const root = byId.get(commit.startingEnterId);
 const children = new Map<number, Entry[]>();
 for (const entry of entries) {
  if (entry.parentId === null) continue;
  const siblings = children.get(entry.parentId) ?? [];
  siblings.push(entry);
  children.set(entry.parentId, siblings);
 }
 async function readNote(entry: Entry) {
  try {
   return { text: (await openTaskNote({ draft, entry })).initial, error: '' };
  } catch (cause) {
   return { text: '', error: message(cause) };
  }
 }
 const notes = new Map(entries.map(entry => [entry.id, readNote(entry)]));
</script>

{#snippet photos(items: EnterPhoto[], entry: Entry)}
 {#each items as photo (photo.url)}
  <figure>
   <img src={photo.url} alt={photo.description} loading="lazy" />
   <figcaption>
    <div>{photo.description}</div>
    <button type="button" class="button small" aria-label={`Insert ${photo.description} from ${enterName(entry)} into story`} on:click={() => insertPhoto(photo)}>Insert into story</button>
   </figcaption>
  </figure>
 {/each}
{/snippet}

{#snippet branch(entry: Entry)}
 {@const result = results.get(entry.id)}
 {@const body = taskBody(entry)}
 <li>
  <details open>
   <summary>
    <strong>{enterName(entry)}</strong>
    {#if result?.status === 'postponed'}
     <span class="fine">Postponed</span>
    {:else}
     <EnterStatusBadge status={result?.status === 'done' ? 'Completed' : entry.status} />
    {/if}
   </summary>
   {#if entry.location && locationLabel(entry.location)}<p class="fine">{locationLabel(entry.location)}</p>{/if}
   {#if entry.tags.length}<p class="fine">{entry.tags.join(' · ')}</p>{/if}
   {#if (entry.md_body ?? entry.body_md)?.trim()}<h3>Research Notes</h3>{/if}
   {#if body.trim()}<div class="invitation-body">{@html renderMarkdown(body)}</div>{/if}
   {#if entry.notes.trim() && entry.notes !== body}<div class="invitation-body">{@html renderMarkdown(entry.notes)}</div>{/if}
   {#each prompts as prompt}
    {@const answer = entry.metadata?.reflections?.[prompt.label]}
    {#if answer}<p class="reflection"><strong>{prompt.label}</strong> · {prompt.stem} {answer}</p>{/if}
   {/each}
   {#if result?.completedOn}<p class="fine">Completed {dateLabel(result.completedOn)}</p>{/if}
   {#if result?.actualMinutes != null}<p class="fine">{result.actualMinutes} minutes</p>{/if}
   {#if result?.notes.trim()}
    <h3>Completion notes</h3>
    <div class="invitation-body">{@html renderMarkdown(result.notes)}</div>
   {/if}
   {@render photos(storyPhotos(entry, result, '', origin), entry)}
   {#await notes.get(entry.id)}
    <p class="fine" role="status">Loading task notes…</p>
   {:then note}
    {#if note?.error}<p class="alert" role="alert">{note.error}</p>{/if}
    {#if note?.text.trim()}
     <h3>Task notes</h3>
     <div class="invitation-body">{@html renderMarkdown(note.text)}</div>
     {@const known = new Set(storyPhotos(entry, result, '', origin).map(photo => photo.url))}
     {@render photos(storyPhotos(entry, result, note.text, origin).filter(photo => !known.has(photo.url)), entry)}
    {/if}
   {/await}
   {#if children.has(entry.id)}
    <ul>
     {#each children.get(entry.id) ?? [] as child (child.id)}
      {@render branch(child)}
     {/each}
    </ul>
   {/if}
  </details>
 </li>
{/snippet}

<aside class="panel" aria-labelledby="work-reference">
 <h2 id="work-reference">{workSetName(commit, root?.interest)}</h2>
 {#if root}
  <ul class="work-tree">{@render branch(root)}</ul>
 {:else}
  <p class="fine">The Enter for this work set is unavailable.</p>
 {/if}
</aside>

<style>
 .reflection { white-space:pre-wrap; color:var(--ink); margin:.5rem 0; }
 aside { overflow-wrap: anywhere; }
 h2 { margin-top: 0; }
 h3 { font-size: 1rem; }
 summary { cursor: pointer; }
 ul { list-style: none; margin: 0; padding: 0; }
 ul ul { margin-top: .5rem; padding-left: .65rem; border-left: 1px solid var(--line); }
 li + li { margin-top: .55rem; }
 figure { margin: .75rem 0; }
 img, .invitation-body :global(img) { display: block; max-width: 100%; max-height: 12rem; object-fit: contain; border-radius: 6px; }
 figcaption { margin-block: .25rem; }
</style>
