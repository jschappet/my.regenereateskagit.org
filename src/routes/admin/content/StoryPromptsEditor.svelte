<script lang="ts">
 import {onMount} from 'svelte';
 import {message} from '$lib/workspace';
 import defaults from '../../../../content/story-prompts.json';

 type Snapshot = {revision: string; prompts: string[]};
 type EditorState = {draft: Snapshot | null; published: Snapshot | null};

 let prompts: string[] = [];
 let state: EditorState | null = null;
 let busy = true;
 let error = '';
 let status = '';

 async function request(init?: RequestInit) {
  const response = await fetch('/api/config/story-prompts/draft', {
   ...init, cache: 'no-store'
  });
  if (!response.ok) {
   const body = await response.json().catch(() => null);
   throw new Error(body?.message ?? `Heron returned HTTP ${response.status}.`);
  }
  state = await response.json() as EditorState;
  prompts = [...(state.draft?.prompts ?? defaults)];
 }

 async function load() {
  busy = true;
  error = '';
  status = '';
  try {
   await request();
  } catch (cause) {
   error = message(cause);
  } finally {
   busy = false;
  }
 }

 async function save(publish: boolean) {
  busy = true;
  error = '';
  status = '';
  try {
   await request({
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({revision: state?.draft?.revision ?? null, prompts, publish})
   });
   status = publish ? 'Prompts published for the next site build.' : 'Draft saved.';
  } catch (cause) {
   error = message(cause);
  } finally {
   busy = false;
  }
 }

 function move(index: number, offset: number) {
  const reordered = [...prompts];
  const destination = index + offset;
  [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
  prompts = reordered;
 }

 onMount(load);
</script>

<details class="panel">
 <summary>Story prompts</summary>
 {#if error}<p role="alert" class="alert">{error}</p>{/if}
 {#if status}<p role="status">{status}</p>{/if}
 {#if state}
  <p>Published prompts appear in Draft Story after the next site build and deploy.</p>
  {#if state.draft && state.draft.revision !== state.published?.revision}
   <p>There is a saved draft ready to publish.</p>
  {/if}
  <fieldset disabled={busy}>
   <legend>Prompt order</legend>
   {#each prompts as _, index}
    <label for={`story-prompt-${index}`}>Prompt {index + 1}</label>
    <textarea id={`story-prompt-${index}`} rows="2" bind:value={prompts[index]}></textarea>
    <div class="row wrap">
     <button class="button" type="button" aria-label={`Move prompt ${index + 1} up`} disabled={index === 0} on:click={() => move(index, -1)}>Move up</button>
     <button class="button" type="button" aria-label={`Move prompt ${index + 1} down`} disabled={index === prompts.length - 1} on:click={() => move(index, 1)}>Move down</button>
     <button class="button" type="button" aria-label={`Remove prompt ${index + 1}`} on:click={() => prompts = prompts.filter((_, item) => item !== index)}>Remove</button>
    </div>
   {/each}
   <div class="row wrap actions">
    <button class="button" type="button" on:click={() => prompts = [...prompts, '']}>Add prompt</button>
    <button class="button" type="button" disabled={!prompts.length || prompts.some(prompt => !prompt.trim())} on:click={() => save(false)}>Save draft</button>
    <button class="button primary" type="button" disabled={!prompts.length || prompts.some(prompt => !prompt.trim())} on:click={() => save(true)}>Publish prompts</button>
   </div>
  </fieldset>
 {/if}
 {#if busy && !state}<p role="status">Loading prompts…</p>{/if}
 {#if error}<button class="button" type="button" disabled={busy} on:click={load}>Reload prompts</button>{/if}
</details>

<style>
 details { margin-bottom: 1rem; }
 summary { cursor: pointer; font-weight: 600; }
 fieldset { border: 0; padding: 0; min-inline-size: 0; }
 legend { font-weight: 600; }
 label { display: block; margin-top: 1rem; }
 textarea { width: 100%; }
 .actions { margin-top: 1rem; }
</style>
