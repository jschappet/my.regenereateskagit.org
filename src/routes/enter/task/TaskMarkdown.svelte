<script lang="ts">
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { ApiError, message } from '$lib/workspace';
 import { useAutosave } from '../autosave';

 export let initial: string;
 export let label: string;
 export let persist: (markdown: string) => Promise<unknown>;
 let text = initial;
 let saved = initial;
 let preview = false;
 let saving = false;
 let error = '';
 $: autosave.schedule(text !== saved, !!error);

 const autosave = useAutosave(() => text !== saved, save);
 export function flush() { return autosave.flush(); }

 async function save() {
  const submitted = text;
  saving = true;
  error = '';
  try {
   await persist(submitted);
   saved = submitted;
   return true;
  } catch (cause) {
   error = cause instanceof ApiError && cause.status === 409
    ? 'This workspace changed elsewhere. Your edits are still here.'
    : message(cause);
   return false;
  } finally {
   saving = false;
  }
 }
</script>

<div class="row wrap between">
 <p class="fine">{label} · Markdown</p>
 <div class="row wrap" role="group" aria-label="Markdown view">
  <button type="button" class="button small" class:primary={!preview} aria-pressed={!preview} on:click={() => { preview = false; }}>Edit</button>
  <button type="button" class="button small" class:primary={preview} aria-pressed={preview} on:click={() => { preview = true; }}>Preview</button>
 </div>
</div>
{#if preview}
 <div class="invitation-body markdown-preview" aria-label={label}>
  {#if text.trim()}{@html renderMarkdown(text)}{:else}<p class="fine">Nothing to preview yet.</p>{/if}
 </div>
{:else}
 <textarea aria-label={label} rows="8" bind:value={text}></textarea>
{/if}
<p class="fine" role="status">{saving ? 'Saving…' : error ? 'Changes could not be saved' : text !== saved ? 'Saving soon…' : 'Saved'}</p>
{#if error}
 <p class="alert" role="alert">{error}</p>
 <button type="button" class="button" on:click={flush}>Retry save</button>
{/if}

<style>
 textarea { font-family: ui-monospace, monospace; margin-block: .5rem; }
 .markdown-preview { padding: .5rem 0; overflow-wrap: anywhere; }
 .markdown-preview :global(img) { max-width: 100%; }
</style>
