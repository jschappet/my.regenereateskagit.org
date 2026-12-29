<script lang="ts">
 import {onMount,onDestroy} from 'svelte';
 import {beforeNavigate} from '$app/navigation';
 import {ApiError,loadDocument,message,stableDocumentId} from '$lib/workspace';
 import {sheetKey} from '$lib/paper-story.mjs';
 import type {Draft} from '$lib/types';
 import {photoHint,photoTypes,preparePhoto,uploadEnterPhoto} from '../enter/photo-upload';
 import {readWorkspaceTree,saveWorkspace,type WorkspaceTree} from '../enter/workspaces';

 export let sheet:string;
 export let user:number;
 let id='', error='', preview='', uploaded='', kind='Handwritten page', status='';
 let loading=true, ready=false, busy=false, preparing=false;
 let draft:Draft|null=null;
 let file:File|undefined;
 let input:HTMLInputElement;
 const title='Paper story · '+sheet;
 let tree:WorkspaceTree={version:1,trashedIds:[],entries:[{
  id:1,parentId:null,interest:title,status:'Active',tags:['skagit-story','paper-story',sheet],
  location:'',notes:'',metadata:{sheetId:sheet},photos:[]
 }]};
 async function open() {
  loading=true;error='';
  try {
   id=await stableDocumentId(sheetKey(sheet,user));
   try { draft=await loadDocument(id); }
   catch(cause) { if (!(cause instanceof ApiError && cause.status===404)) throw cause; }
   if(draft){
    tree=readWorkspaceTree(draft);
    if(draft.submitted_by!==user || tree.entries[0]?.metadata?.sheetId!==sheet)
     throw new Error('This sheet could not be matched to your account.');
   }
   ready=true;
  } catch(cause) {error=message(cause);}
  finally {loading=false;}
 }
 onMount(()=>{void open();});
 onDestroy(()=>{if(preview) URL.revokeObjectURL(preview);});
 beforeNavigate(({cancel})=>{if(busy)cancel();});

 async function choose(){
  error=status=uploaded='';
  if(preview)URL.revokeObjectURL(preview);
  preview='';
  file=undefined;
  const selected=input.files?.[0];
  if (!selected) return;
  preparing=true;
  try {
   file=await preparePhoto(selected);
   preview=URL.createObjectURL(file);
  } catch(cause) {
   input.value='';
   error=message(cause);
  } finally {preparing=false;}
 }
 async function save(){
  if (!ready || !file || busy) return;
  error='';busy=true;
  try {
   uploaded ||= await uploadEnterPhoto(file);
   const photo={url:uploaded,description:kind+' · '+sheet};
   const [entry,...rest]=tree.entries;
   const updated={...tree,entries:[{...entry,photos:[...(entry.photos??[]),photo]},...rest]};
   draft=await saveWorkspace(title,updated,draft,id);
   tree=updated;
   input.value='';
   choose();
   status='Photo linked to sheet '+sheet+'.';
   kind='Related photo';
  } catch(cause) {error=message(cause);}
  finally {busy=false;}
 }
</script>

<h1>Paper story</h1>
<p class="code">Sheet <strong>{sheet}</strong></p>
{#if loading}
 <p role="status">Checking your sheet…</p>
{:else if !ready}
 <button class="button" on:click={open}>Retry</button>
{:else}
 <p>Match the code above to your paper. Upload the whole page or a photo that goes with your story.</p>
 <form on:submit|preventDefault={save}>
  <fieldset disabled={busy || preparing}>
   <label>What are you adding?
    <select bind:value={kind}><option>Handwritten page</option><option>Related photo</option></select>
   </label>
   <label>Choose a photo
    <input type="file" bind:this={input} accept={photoTypes.join(',')} on:change={choose}/>
   </label>
   <small>{photoHint}</small>
   {#if preparing}<p role="status">Preparing photo…</p>{/if}
   {#if preview}<img src={preview} alt="Selected for upload" />{/if}
   <p>Only upload with the writer’s permission. Leave out private details. Anyone with the image link can view it. Uploading won’t publish it on the map.</p>
   <button class="button primary" disabled={!file || busy}>{busy?'Linking photo…':'Link photo to '+sheet}</button>
  </fieldset>
 </form>
 {#if status}<p role="status"><strong>{status}</strong></p>{/if}
 {#if tree.entries[0].photos?.length}
  <h2>Your photos for this sheet</h2>
  {#each tree.entries[0].photos ?? [] as photo}
   <figure><img src={photo.url} alt={photo.description} /><figcaption>{photo.description}</figcaption></figure>
  {/each}
 {/if}
 <a class="button" href="/?sheet">Enter another sheet ID</a>
{/if}
{#if error}<p class="alert" role="alert">{error}</p>{/if}

<style>
 h1 {font-size:2.15rem;margin-bottom:.6rem}
 p {line-height:1.5;color:#334d36}
 .code {background:#e5efdc;padding:.75rem;border-radius:.5rem}
 .code strong {font-family:monospace;letter-spacing:.08em}
 select {font-size:1rem}
 img {display:block;width:100%;max-height:40dvh;object-fit:contain;margin:1rem 0}
 figure {margin:1rem 0}
 .primary {width:100%}
 h2 {margin-top:1.5rem}
 a {margin-top:1rem}
</style>
