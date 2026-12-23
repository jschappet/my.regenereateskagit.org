<script lang="ts">
 import { message } from '$lib/workspace';
 import type { Draft } from '$lib/types';
 import type { Entry } from '../sample-tree';
 import type { CommitResult } from '../workspaces';
 import { enterName, taskBody } from '../task/tasks';
 import { openTaskNote } from '../task/task-notes';
 import { storyText } from '$lib/markdown.mjs';
 import type { EnterPhoto } from '../sample-tree';
 import { storyPhotos } from './story-template';

 export let draft: Draft;
 export let tasks: {entry: Entry; result: CommitResult; parent?: string}[];
 export let origin: string;
 export let insert: (value: string, photos: EnterPhoto[]) => void;
 let dialog: HTMLDialogElement;
 let current: typeof tasks[number] | undefined;
 let text = '';
 let selected: string[] = [];
 let note = '';
 let error = '';
 let loading = false;
 let request = 0;
 export function open() {
  reset();
  dialog.showModal();
 }
 function reset() {
  request++;
  current = undefined;
  text = note = error = '';
  selected = [];
 }
 async function choose(task: typeof tasks[number]) {
  current = task;
  const id = ++request;
  loading = true;
  error = '';
  try {
   const value = await openTaskNote({draft, entry: task.entry});
   if (id === request) note = value.initial;
  } catch (cause) {
   if (id === request) error = message(cause);
  } finally {
   if (id === request) loading = false;
  }
 }
 function sources(entry: Entry, result: CommitResult, privateNote: string) {
  const items = [
   ['Completion notes', result.notes], ['Task description', taskBody(entry)],
   ['Notes', entry.notes], ...Object.entries(entry.metadata?.reflections ?? {}),
   ['Private note', privateNote]
  ];
  const excerpts = items.map(([label,value]) => [label, storyText(value ?? '')]);
  return excerpts.filter(([,value], index) => value.trim() && excerpts.findIndex(item => item[1] === value) === index);
 }
 $: photos = current ? storyPhotos(current.entry, current.result, note, origin) : [];
 $: chosen = photos.filter(photo => selected.includes(photo.url));
</script>

<dialog bind:this={dialog} aria-labelledby="picker-title" on:close={reset}>
 <header>
  {#if current}<button class="button" on:click={reset}>‹ Tasks</button>{/if}
  <h2 id="picker-title">{current ? enterName(current.entry) : 'Completed tasks'}</h2>
  <button class="button" on:click={() => dialog.close()}>Close</button>
 </header>
 <section>
 {#if current}
  {#each sources(current.entry, current.result, note) as [label, value]}
   <button class="source" on:click={() => text = [text, value].filter(Boolean).join('\n\n')}>
    <strong>＋ {label}</strong><span>{value}</span>
   </button>
  {/each}
  {#if loading}<p role="status">Loading private note…</p>
  {:else if error}<p role="alert">{error}</p><button class="button" on:click={() => current && choose(current)}>Retry</button>{/if}
  <div class="photos">
   {#each photos as photo}
    <label><img src={photo.url} alt="" loading="lazy" />
     <input type="checkbox" value={photo.url} bind:group={selected} /> {photo.description}
    </label>
   {/each}
  </div>
  <label>Text to add<textarea rows="5" bind:value={text}></textarea></label>
  <small>Only the text above and checked photos will be copied into your answer.</small>
 {:else}
  {#each tasks as task}
   <button class="source" on:click={() => choose(task)}>
    {#if task.parent}<small>{task.parent}</small>{/if}
    <strong>{enterName(task.entry)} ›</strong>
    <span>{task.result.completedOn}</span>
   </button>
  {/each}
 {/if}
 </section>
 {#if current}
  <footer><button class="button primary" disabled={!text.trim() && !chosen.length} on:click={() => { dialog.close(); insert(text.trim(), chosen); }}>Add to answer</button></footer>
 {/if}
</dialog>

<style>
 dialog { width:min(100%,34rem); max-width:100%; max-height:88dvh; margin:auto auto 0; padding:0; border:0; border-radius:1.25rem 1.25rem 0 0; color:var(--ink); overflow-wrap:anywhere; }
 dialog[open] { display:flex; flex-direction:column; }
 dialog::backdrop { background:#102e2a77; }
 header,footer { display:flex; align-items:center; gap:.5rem; padding:.85rem; }
 header { border-bottom:1px solid var(--line); }
 h2 { flex:1; font-size:1.1rem; margin:0; }
 section { overflow:auto; padding:0 1rem 1rem; overscroll-behavior:contain; }
 footer { padding-bottom:max(1rem,env(safe-area-inset-bottom)); }
 button { min-height:44px; }
 footer button,.source { width:100%; }
 .source { display:grid; gap:.25rem; background:none; color:inherit; text-align:left; padding:1rem 0; border:0; border-bottom:1px solid var(--line); font:inherit; cursor:pointer; }
 .source span { display:-webkit-box; line-clamp:3; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
 .photos { display:grid; grid-template-columns:1fr 1fr; gap:.75rem; margin:1rem 0; }
 input[type=checkbox] { width:auto; }
 img { width:100%; height:7rem; object-fit:cover; border-radius:.5rem; }
 textarea { width:100%; font-size:1rem; }
 @media(min-width:650px){dialog {margin:auto; border-radius:1rem;}}
</style>
