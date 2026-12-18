<script lang="ts">
 import { goto } from '$app/navigation';
 import { message } from '$lib/workspace';
 import { saveWorkspace, workspaceUrl } from './workspaces';

 let dialog: HTMLDialogElement;
 let nameInput: HTMLInputElement;
 let creating = false;
 let createError = '';
 let title = '';
 let pendingId: string | null = null;
 let saved = false;

 export function open() {
  if (dialog.open || creating) return;
  dialog.showModal();
  nameInput.focus();
 }

 function reset() {
  title = '';
  createError = '';
  pendingId = null;
  saved = false;
 }

 async function createWorkspace() {
  const name = title.trim();
  if (!name || creating) return;
  creating = true;
  createError = '';
  const id = pendingId ??= crypto.randomUUID();
  try {
   if (!saved) {
    await saveWorkspace(name, {
     version: 1,
     entries: [{ id: 1, parentId: null, interest: name, status: 'Active', tags: [], location: '', notes: '' }],
     trashedIds: []
    }, null, id);
    saved = true;
   }
   await goto(workspaceUrl(id));
   dialog.close();
  } catch (error) {
   createError = message(error);
  } finally {
   creating = false;
  }
 }
</script>

<dialog class="modal" bind:this={dialog} aria-labelledby="new-workspace-heading" on:close={reset}
 on:cancel={(event) => { if (creating) event.preventDefault(); }}>
 <h2 id="new-workspace-heading">New Workspace</h2>
 <form on:submit|preventDefault={createWorkspace}>
  <label for="workspace-name">Workspace name</label>
  <input id="workspace-name" bind:this={nameInput} bind:value={title} required readonly={creating || saved} />
  {#if createError}<p class="alert" role="alert">{createError}</p>{/if}
  <div class="row wrap">
   <button class="button primary" type="submit" disabled={creating || !title.trim()}>{creating ? 'Opening…' : saved ? 'Open Workspace' : 'Create Workspace'}</button>
   <button class="button" type="button" disabled={creating} on:click={() => dialog.close()}>Cancel</button>
  </div>
 </form>
</dialog>

<style>
 input { width: 100%; }
 form .row { margin-top: 1rem; }
</style>
