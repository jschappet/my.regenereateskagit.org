<script lang="ts">
 import { page } from '$app/stores';
 import { message } from '$lib/workspace';
 import { photoTypes, uploadEnterPhoto } from './photo-upload';
 import { displayPhotoUrl } from './photo-url';

 export let photos: string[];
 export let uploading = false;
 export let disabled = false;

 let dialog: HTMLDialogElement;
 let errors: string[] = [];

 export function open() {
  errors = [];
  dialog.showModal();
 }

 async function upload(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (!files.length || uploading || disabled) return;
  errors = [];
  uploading = true;
  try {
   for (const file of files) {
    try {
     const url = await uploadEnterPhoto(file);
     photos = [...new Set([...photos, url])];
    } catch (error) {
     errors = [...errors, file.name + ' — ' + message(error)];
    }
   }
  } finally {
   uploading = false;
  }
 }

 function makeCover(index: number) {
  photos = [photos[index], ...photos.filter((_, position) => position !== index)];
 }
</script>

<dialog class="modal photo-dialog" bind:this={dialog} aria-labelledby="idea-tree-photos"
 on:cancel={(event) => { if (uploading) event.preventDefault(); }}>
 <h2 id="idea-tree-photos">Photos</h2>
 <label>Add photos
  <input type="file" multiple accept={photoTypes.join(',')} on:change={upload} disabled={disabled || uploading} />
 </label>
 {#if uploading}<p role="status">Uploading photos…</p>{/if}
 {#if errors.length}
  <ul class="alert" role="alert">{#each errors as error}<li>{error}</li>{/each}</ul>
 {/if}
 {#if photos.length}
  <ul class="gallery">
   {#each photos as photo, index}
    {@const url = displayPhotoUrl(photo, $page.url.origin)}
    <li>
     {#if url}<img src={url} alt={'Idea Tree photo ' + (index + 1)} loading="lazy" />{/if}
     <div class="row wrap">
      {#if index === 0}<span class="fine">Cover photo</span>
      {:else}<button type="button" class="text-button" disabled={disabled || uploading} on:click={() => makeCover(index)}>Make cover</button>{/if}
      <button type="button" class="text-button" aria-label={'Remove photo ' + (index + 1)} disabled={disabled || uploading} on:click={() => { photos = photos.filter((_, position) => position !== index); }}>Remove</button>
     </div>
    </li>
   {/each}
  </ul>
 {/if}
 <div class="row photo-actions">
  <button type="button" class="button primary" disabled={uploading} on:click={() => dialog.close()}>Done</button>
 </div>
</dialog>

<style>
 .photo-dialog { max-height: calc(100dvh - 2rem); overflow-y: auto; }
 .photo-actions { margin-top: 1rem; justify-content: flex-end; }
 h2 { margin: 0 0 .65rem; }
 input { width: 100%; }
 .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: .85rem; list-style: none; padding: 0; margin: .85rem 0 0; }
 .gallery img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 6px; margin-bottom: .4rem; }
</style>
