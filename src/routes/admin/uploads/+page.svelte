<script lang="ts">
 import {onMount,tick} from 'svelte';
 import {api,message,session} from '$lib/workspace';

 type Upload = {
  id:string; original_filename:string; file_path:string; content_type:string; size_bytes:number;
  uploaded_at:string; uploaded_by:number|null; username:string|null;
  document_id:string|null; sheet_id:string|null; url?:string; full_url?:string;
  review_status:'pending'|'reviewed'|'removed'; removed_at:string|null; removed_by:number|null;
 };
 type Results = {uploads:Upload[];before:number|null};
 let rows:Upload[]=[];
 let before:number|null=null;
 let search='', query='', filter='active', error='', notice='', busy=false;
 let selected:Upload|null=null;
 let dialog:HTMLDialogElement;
 let dialogError='';
 $: admin=$session.profile?.roles.includes('admin');

 function date(value:string) {
  return new Date(value.replace(' ','T')+'Z').toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
 }
 function size(bytes:number) {
  if(bytes<1024)return bytes+' B';
  return bytes<1048576?Math.ceil(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB';
 }
 function previewable(row:Upload) {
  return row.url && /^image\/(jpeg|png|webp|gif)$/.test(row.content_type) && /\.(jpe?g|png|webp|gif)$/i.test(row.file_path);
 }
 async function load(append=false) {
  if(!admin || busy)return;
  busy=true;error=notice='';
  if(!append){query=search.trim();rows=[];before=null;}
  try {
   if(!await api.has('upload_list')) throw new Error('Upload tracking is unavailable. Check the Heron deployment and your site permissions.');
   const result=await api.call<Results>('upload_list',{q:query,status:filter,...(append?{before}:{})});
   if(!result)throw new Error('The upload list could not be loaded.');
   rows=append?[...rows,...result.uploads]:result.uploads;
   before=result.before;
  } catch(cause){ error=message(cause); }
  finally{busy=false;}
 }
 async function confirmRemoval(row:Upload){
  selected=row;dialogError='';
  await tick();
  dialog.showModal();
 }
 async function act(row:Upload,remove:boolean){
  if(!admin || busy)return;
  busy=true;error=notice=dialogError='';
  try{
   await api.call(remove?'upload_remove':'upload_review',{id:row.id});
   if(remove || filter==='pending')rows=rows.filter(item=>item.id!==row.id);
   else rows=rows.map(item=>item.id===row.id?{...item,review_status:'reviewed'}:item);
   if(remove)dialog.close();
   notice=row.original_filename+(remove?' was removed.':' was marked reviewed.');
  }catch(cause){
   if(remove)dialogError=message(cause);
   else error=message(cause);
  }finally{busy=false;}
 }
 onMount(()=>{void load();});
</script>

<svelte:head><title>Uploads · Administration</title></svelte:head>
<a class="text-link" href="/admin/">← Administration</a>
<h1>Uploads</h1>
{#if !admin}
 <p class="panel">Only site administrators can manage uploads.</p>
{:else}
 <p>Find files uploaded to this site since tracking began. Reviewing a file doesn’t publish its story.</p>
 <form on:submit|preventDefault={()=>load()}>
  <label>Search uploads
   <input type="search" placeholder="Sheet ID, filename, username or ID" maxlength="256" bind:value={search} disabled={busy} />
  </label>
  <label>Status
   <select bind:value={filter} disabled={busy} on:change={async()=>{await tick();await load();}}>
    <option value="active">All active</option><option value="pending">Pending review</option>
    <option value="reviewed">Reviewed</option><option value="removed">Removed</option>
   </select>
  </label>
  <button class="button primary" disabled={busy}>Search</button>
 </form>
 {#if error}<p class="alert" role="alert">{error}</p>{/if}
 <p class="result" role="status">{busy?'Working…':notice || (rows.length?rows.length+' shown':'')}</p>
 {#each rows as row (row.id)}
  <article class="panel">
   {#if previewable(row)}
    <a class="thumb" href={row.url} target="_blank" rel="noopener noreferrer" aria-label={'Open '+row.original_filename}>
     <img src={row.url} loading="lazy" alt={row.original_filename} />
    </a>
   {:else}
    <div class="thumb placeholder">{row.removed_at?'Removed':row.content_type}</div>
   {/if}
   <div class="body">
    <div class="row wrap"><span class="state" class:reviewed={row.review_status==='reviewed'}>{row.review_status}</span>
     {#if row.sheet_id}<strong>Sheet {row.sheet_id}</strong>{/if}
    </div>
    <h2>{row.original_filename}</h2>
    <p>{row.username ?? 'Former user'} · {date(row.uploaded_at)} · {size(row.size_bytes)}</p>
    {#if row.full_url}<a class="text-link" href={row.full_url} target="_blank" rel="noopener noreferrer">View original photo</a>{/if}
    <details>
     <summary>File details</summary>
     <div>Upload ID · {row.id}</div>
     <div>Uploader ID · {row.uploaded_by ?? 'Unavailable'}</div>
     <div>Stored file · {row.file_path}</div>
     <div>Type · {row.content_type}</div>
     <div>Source document · {row.document_id ?? 'No linked draft'}</div>
    </details>
    {#if row.removed_at}<p>Removed {date(row.removed_at)} by user {row.removed_by ?? 'unknown'}</p>{/if}
   </div>
   {#if !row.removed_at}
    <div class="row wrap actions">
     {#if row.review_status==='pending'}<button class="button" disabled={busy} on:click={()=>act(row,false)}>Mark reviewed</button>{/if}
     <button class="button danger" disabled={busy} on:click={()=>confirmRemoval(row)}>Remove</button>
    </div>
   {/if}
  </article>
 {:else}
  {#if !busy && !error}<p class="panel">{before?'No more uploads on this page.':'No uploads match this view.'}</p>{/if}
 {/each}
 {#if before}<button class="button" disabled={busy} on:click={()=>load(true)}>Load more</button>{/if}
 <dialog class="modal" bind:this={dialog} aria-labelledby="confirm-title" on:cancel={event=>{if(busy)event.preventDefault();}} on:close={()=>selected=null}>
  {#if selected}
   <h2 id="confirm-title">Permanently remove this file?</h2>
   <strong>{selected.original_filename}</strong>
   {#if selected.sheet_id}<p>Sheet {selected.sheet_id}</p>{/if}
   <p>This deletes {selected.full_url?'both the original and resized photo':'the file'} from the server. Links to it in stories or other pages will stop working. The removal record stays in the admin history.</p>
   {#if dialogError}<p role="alert" class="alert">{dialogError}</p>{/if}
   <div class="row wrap">
    <button class="button" disabled={busy} on:click={()=>dialog.close()}>Cancel</button>
    <button class="button confirm" disabled={busy} on:click={()=>selected && act(selected,true)}>Remove permanently</button>
   </div>
  {/if}
 </dialog>
{/if}

<style>
 h1{margin:1rem 0 .5rem}
 form,article{display:grid;align-items:end;gap:1rem;grid-template-columns:minmax(0,1fr) 11rem auto}
 label{margin:0}
 input,select,.button{min-height:44px;font-size:.9rem}
 .result{margin:.8rem 0}
 article{grid-template-columns:7rem minmax(0,1fr) auto;align-items:center;padding:1rem;margin-bottom:.8rem}
 article,dialog{overflow-wrap:anywhere}
 .thumb{width:100%;aspect-ratio:1;display:grid;place-items:center;overflow:hidden;background:#eef1e8;border-radius:.5rem}
 img{width:100%;height:100%;object-fit:contain;min-height:0}
 .placeholder{font-size:.8rem;color:#555e4b}
 .state{border-radius:1rem;background:#f4ead4;color:#684815;padding:.3rem .6rem;text-transform:capitalize;font-size:.8rem}
 .reviewed{background:#e4efdf;color:#315a42}
 h2{margin:.5rem 0 0;font-size:1.35rem}
 .body p,details{font-size:.88rem;line-height:1.55;margin:.3rem 0;color:#475748}
 summary{cursor:pointer}
 .danger{color:#912e21;background:#fff9f6;border-color:#e6b6a9}
 .confirm{background:#922f21;color:white;border-color:#922f21}
 dialog p{font-size:1rem}
 @media(max-width:950px){
  article{grid-template-columns:5rem minmax(0,1fr);align-items:start;gap:.75rem}
  .actions{grid-column:1/-1}
  form{grid-template-columns:minmax(0,1fr) auto}
  label:first-child{grid-column:1/-1}
  input,select{font-size:1rem}
 }
</style>
