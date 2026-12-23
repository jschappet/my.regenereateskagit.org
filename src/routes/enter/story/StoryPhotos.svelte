<script lang="ts">
 import { onMount, tick } from 'svelte';
 import { message } from '$lib/workspace';
 import type { Draft } from '$lib/types';
 import type { Entry, EnterPhoto } from '../sample-tree';
 import type { CommitResult } from '../workspaces';
 import { storyPhotos } from './story-template';
 import { openTaskNote } from '../task/task-notes';
 import { photoTypes, uploadEnterPhoto } from '../photo-upload';
 import { displayPhotoUrl } from '../photo-url';

 export let draft: Draft;
 export let origin: string;
 export let tasks: {entry: Entry; result: CommitResult | undefined}[];
 export let selected: EnterPhoto[];
 export let inline: EnterPhoto[];
 export let uploads: EnterPhoto[];
 export let uploading: boolean;
 export let change: (items:EnterPhoto[]) => void;

 let errors: string[] = [];
 let failed: typeof tasks = [];
 let candidates = tasks.flatMap(({entry,result}) => storyPhotos(entry,result,'',origin));
 let loading = false;
 async function loadNotes(items: typeof tasks) {
  loading = true;
  failed = [];
  await Promise.all(items.map(async task => {
   try {
    const note = await openTaskNote({draft, entry:task.entry});
    if (note.initial.trim()) candidates = [...candidates, ...storyPhotos(task.entry,task.result,note.initial,origin)];
   } catch {
    failed = [...failed,task];
   }
  }));
  loading = false;
 }
 onMount(() => { void loadNotes(tasks); });
 $: gallery = Array.from(new Map([...candidates,...uploads,...inline,...selected]
  .map(photo => [displayPhotoUrl(photo.url,origin), photo])).entries()).filter(([url]) => url);
 function toggle(photo:EnterPhoto, checked:boolean) {
  change(checked ? [...selected,photo] : selected.filter(item => item.url !== photo.url));
 }
 async function upload(event:Event) {
  const input = event.currentTarget as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  errors = [];
  uploading = true;
  try {
   for (const file of files) {
    try {
     const url = await uploadEnterPhoto(file);
     const photo = {url,description:'Project photo ' + (uploads.length + 1)};
     if (!uploads.some(item => item.url === url)) uploads = [...uploads,photo];
     if (![...selected,...inline].some(item => item.url === url)) change([...selected,photo]);
     await tick();
    } catch (cause) {
     errors = [...errors,file.name + ' — ' + message(cause)];
    }
   }
  } finally { uploading = false; }
 }
</script>

<p>Choose photos from this work set or add your own. Selected photos appear at the end of your story.</p>
<label class="upload">Add photos
 <input type="file" multiple accept={photoTypes.join(',')} on:change={upload} disabled={uploading} />
</label>
{#if uploading}<p role="status">Uploading photos…</p>{/if}
{#each errors as error}<p class="alert" role="alert">{error}</p>{/each}
{#if loading}<p role="status">Checking task notes for photos…</p>{/if}
{#if failed.length}<button class="button" on:click={() => loadNotes(failed)}>Retry missing task photos</button>{/if}
{#if gallery.length}
 <p role="status">{selected.length} selected</p>
 <div class="gallery">
  {#each gallery as [url, photo] (url)}
   {@const attached = inline.some(item => displayPhotoUrl(item.url,origin) === url)}
   {@const checked = selected.some(item => displayPhotoUrl(item.url,origin) === url)}
   <label class:checked={checked || attached}>
    <img src={url} alt="" loading="lazy" />
    <span><input type="checkbox" checked={checked || attached} disabled={attached}
     on:change={event => toggle(photo,event.currentTarget.checked)} />
     {attached ? 'In an answer' : photo.description}</span>
   </label>
  {/each}
 </div>
{:else if !loading}
 <p>No photos yet. You can continue without one.</p>
{/if}

<style>
 .upload { font-size:1rem; }
 .gallery { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,8rem),1fr)); gap:.65rem; }
 .gallery label { margin:0; cursor:pointer; border:2px solid var(--line); border-radius:.65rem; overflow:hidden; font-size:.875rem; overflow-wrap:anywhere; }
 .checked { background:#e5eddf; border-color:#426044 !important; }
 img { display:block; width:100%; aspect-ratio:4/3; object-fit:cover; }
 span { display:flex; align-items:center; padding:.5rem; gap:.45rem; min-height:44px; }
 input[type=checkbox] { flex:none; margin:0; width:1.15rem; height:1.15rem; accent-color:#426044; }
</style>
