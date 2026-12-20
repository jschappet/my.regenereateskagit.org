<script lang="ts">
 import { page } from '$app/stores';
 import { message } from '$lib/workspace';
 import CommitPhoto from '../commit/CommitPhoto.svelte';
 import { displayPhotoUrl } from '../photo-url';
 import type { EnterPhoto, Entry } from '../sample-tree';
 import { enterName } from './tasks';

 export let entry: Entry;
 export let readonly = false;
 export let persist: (photo: EnterPhoto) => Promise<void>;

 let dialog: HTMLDialogElement;
 let url = '';
 let description = '';
 let uploading = false;
 let saving = false;
 let error = '';

 function open() {
  url = '';
  description = '';
  error = '';
  dialog.showModal();
 }

 async function save() {
  if (!displayPhotoUrl(url, $page.url.origin) || !description.trim() || saving || uploading) return;
  saving = true;
  error = '';
  try {
   await persist({ url, description: description.trim() });
   dialog.close();
  } catch (cause) {
   error = message(cause);
  } finally {
   saving = false;
  }
 }
</script>

{#if entry.photos?.length}
 <div class="photos">
  {#each entry.photos as photo}
   {@const src = displayPhotoUrl(photo.url, $page.url.origin)}
   {#if src}
    <figure>
     <a href={src} target="_blank" rel="noopener noreferrer"><img {src} alt={photo.description} loading="lazy" /></a>
     <figcaption>{photo.description}</figcaption>
    </figure>
   {/if}
  {/each}
 </div>
{/if}
{#if !readonly}
<button type="button" class="button small add-photo" aria-haspopup="dialog" aria-label={`Add photo for ${enterName(entry)}`} on:click={open}>Add photo</button>

<dialog class="modal" bind:this={dialog} aria-label={`Add photo for ${enterName(entry)}`} on:cancel={event => { if (saving || uploading) event.preventDefault(); }}>
 <h2>Add photo</h2>
 <form on:submit|preventDefault={save}>
  <CommitPhoto label="Photo" bind:url disabled={saving} onUploadChange={active => { uploading = active; }} />
  <label>Short description <input bind:value={description} maxlength="240" required disabled={saving} /></label>
  <p class="fine">Anyone with the photo link may be able to view it.</p>
  {#if error}<p class="alert" role="alert">{error}</p>{/if}
  <div class="row wrap">
   <button type="submit" class="button primary" disabled={!url || !description.trim() || uploading || saving}>{saving ? 'Saving…' : 'Save photo'}</button>
   <button type="button" class="button" disabled={uploading || saving} on:click={() => dialog.close()}>Cancel</button>
  </div>
 </form>
</dialog>
{/if}

<style>
 .photos { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: .75rem; }
 figure { width: min(10rem, 100%); margin: 0; }
 img { display: block; width: 100%; max-height: 8rem; object-fit: contain; }
 figcaption { margin-top: .25rem; font-size: .85rem; }
 .add-photo { margin-top: .75rem; background:transparent; border:1px dashed #869783; color:var(--green); padding:9px 13px; font-size:13px; }
</style>
