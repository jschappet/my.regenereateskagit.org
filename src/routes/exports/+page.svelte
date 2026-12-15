<script lang="ts">
 import { page } from '$app/stores';
 import { api, documents, loadingDocuments, message, notify, session } from '$lib/workspace';
 import { buildEnterArchive, enterArchiveDocuments, enterArchivePreview } from '$lib/export.mjs';
 import Icon from '$lib/Icon.svelte';
 import type { Draft } from '$lib/types';

 let selected = $page.url.searchParams.get('id') ?? '';
 let history = false;
 let busy = false;
 let error = '';
 let progress = '';
 let complete = false;
 let warnings: string[] = [];

 $: workspaces = $documents.filter(doc => doc.doc_type === 'enter_workspace' && doc.submitted_by === $session.profile?.user?.id);
 $: if (workspaces.length && !workspaces.some(doc => doc.revision.document_id === selected)) {
  selected = workspaces[0].revision.document_id;
 }
 $: parent = workspaces.find(doc => doc.revision.document_id === selected);
 $: preview = parent ? previewFiles(parent, $documents) : [];

 function previewFiles(workspace: Draft, all: Draft[]) {
  try {
   return enterArchivePreview(workspace, enterArchiveDocuments(workspace, all));
  } catch {
   return ['workspace.md'];
  }
 }

 async function download() {
  if (!parent || busy) return;
  busy = true;
  error = '';
  complete = false;
  const id = parent.revision.document_id;
  try {
   progress = 'Loading your latest saved work…';
   const latest = await api.call<{ drafts: Draft[] }>('content_list', { mine: true });
   const latestParent = latest?.drafts.find(doc => doc.revision.document_id === id && doc.doc_type === 'enter_workspace');
   if (!latest || !latestParent) throw new Error('This Enter Workspace is no longer available.');
   const result = await buildEnterArchive({
    parent: latestParent, documents: latest.drafts, client: api, history,
    origin: location.origin, onProgress: (text: string) => { progress = text; }
   });
   const blob = new Blob([result.bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
   const url = URL.createObjectURL(blob);
   const anchor = document.createElement('a');
   anchor.href = url;
   anchor.download = result.filename;
   anchor.click();
   setTimeout(() => URL.revokeObjectURL(url), 60000);
   complete = true;
   warnings = result.warnings;
   notify('Your Enter Workspace folder is ready.');
  } catch (cause) {
   error = message(cause);
  } finally {
   busy = false;
   progress = '';
  }
 }
</script>

<div class="page-heading"><h1>Take it with you.</h1></div>
<div class="export-layout">
 <section class="panel export-options">
  <h2>Download an Enter Workspace</h2>
  <p>Take your Enter tree, work sets, stories, and private task notes as Markdown, along with saved locations, work records, and local attachments.</p>
  {#if $loadingDocuments && !workspaces.length}
   <p role="status">Loading Enter Workspaces…</p>
  {:else if !workspaces.length}
   <p>No Enter Workspaces are available to download. <a class="text-link" href="/enter/">Open Enter Workspaces</a></p>
  {/if}
  <label for="export-workspace">Choose a workspace
   <select id="export-workspace" bind:value={selected} disabled={busy || !workspaces.length}>
    <option value="" disabled>Select a workspace</option>
    {#each workspaces as workspace (workspace.revision.document_id)}
     <option value={workspace.revision.document_id}>{workspace.title}</option>
    {/each}
   </select>
  </label>
  <label class="checkbox-label"><input type="checkbox" bind:checked={history} disabled={busy} />Include saved version history</label>
  <div class="privacy-note"><Icon name="lock" size={18} /><p>Sharing this folder shares its private contents, including task notes and saved locations.</p></div>
  {#if error}<p class="alert" role="alert">{error}</p>{/if}
  <button class="button primary full" on:click={download} disabled={!parent || busy}>
   <Icon name="download" size={17} />{busy ? 'Preparing your folder…' : 'Download workspace folder'}
  </button>
  {#if progress}<p class="fine" role="status">{progress}</p>{/if}
  {#if complete}<p class="success" role="status">Your download is ready.</p>{/if}
  {#if complete && warnings.length}<p class="fine warning">Some attachments remain external links. The archive’s README lists them.</p>{/if}
  <p class="fine">Exports include saved versions. Save any open edits before downloading.</p>
 </section>
 {#if parent}
  <section class="folder-preview" aria-label="Folder preview">
   <h3>{parent.title}/</h3>
   <div class="file-tree">
    {#each preview as path (path)}<div><Icon name="book" size={16} /><code>{path}</code></div>{/each}
    <div><Icon name="clock" size={16} /><code>work-log.md</code></div>
    <div><Icon name="library" size={16} /><code>attachments/</code></div>
    {#if history}<div><Icon name="history" size={16} /><code>history/</code></div>{/if}
    <div><Icon name="book" size={16} /><code>README.md</code></div>
   </div>
   <div class="folder-foot"><p>Open the Markdown files in a text editor or Obsidian.</p></div>
  </section>
 {/if}
</div>
