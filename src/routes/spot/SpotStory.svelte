<script lang="ts">
 import {onMount} from 'svelte';
 import {api,ApiError,loadDocument,message,saveDocument,stableDocumentId} from '$lib/workspace';
 import type {Draft} from '$lib/types';
 import {mapKey} from '$lib/raft-flow.mjs';
 import {storyText} from '$lib/markdown.mjs';
 import {mapLocation, type MapLocation} from '$lib/enter-location.mjs';
 import EnterLocationMap from '$lib/EnterLocationMap.svelte';
 import {activity,eventTree,publicStory,workId} from './event.mjs';
 import {readWorkspaceTree,saveWorkspace} from '../enter/workspaces';

 export let user:number;
 let workspace:Draft|null=null, copy:Draft|null=null;
 let workspaceId='', publicationId='', key='', title='', story='', error='', saved='';
 let point:MapLocation|null=null;
 let loading=true, busy=false, ready=false;
 $: locked=!!copy && !['draft','changes_requested'].includes(copy.status);
 $: approved=copy && ['approved','deployed'].includes(copy.status);
 $: snapshot=JSON.stringify([title,story,point]);
 async function find(id:string) {
  try { return await loadDocument(id); }
  catch(cause) { if(cause instanceof ApiError && cause.status===404)return null; throw cause; }
 }
 async function open() {
  loading=true;error='';
  try {
   workspaceId=await stableDocumentId('storming-the-sound:spot:'+user);
   key=mapKey('enter-'+workspaceId+'-'+workId);
   publicationId=await stableDocumentId(key);
   [workspace,copy]=await Promise.all([find(workspaceId),find(publicationId)]);
   if(workspace){
    const commit=readWorkspaceTree(workspace).commits?.find(item=>item.id===workId);
    if(!commit)throw new Error('This Work Set has changed. Open your workspace to review it.');
    title=commit.storyTitle??'';
    story=storyText(commit.storyMarkdown??'');
    point=commit.storyLocation && typeof commit.storyLocation!=='string' && commit.storyLocation.kind==='map'?commit.storyLocation:null;
    saved=JSON.stringify([title,story,point]);
   }
   ready=true;
  } catch(cause){error=message(cause);}
  finally {loading=false;}
 }
 onMount(()=>{void open();});

 async function save(submit:boolean) {
  if(busy || locked || !ready)return;
  busy=true;error='';
  try {
   const tree=eventTree(title,story,point,new Date().toISOString());
   const payload=submit?publicStory(tree.commits[0],key):null;
   const previous=workspace && readWorkspaceTree(workspace);
   const updated=previous ? {...previous,commits:previous.commits?.map(item=>item.id===workId?
    {...item,storyTitle:tree.commits[0].storyTitle,storyMarkdown:tree.commits[0].storyMarkdown,storyLocation:tree.commits[0].storyLocation}:item)} : tree;
   if(snapshot!==saved){
    workspace=await saveWorkspace(activity,updated,workspace,workspaceId);
    saved=snapshot;
   }
   if(!payload)return;
   await api.call('experiment_workspace_ready');
   const current=await find(publicationId);
   if(current && !['draft','changes_requested'].includes(current.status)){copy=current;return;}
   copy=await saveDocument(payload,current,publicationId);
   const result=await api.call<Draft>('content_submit',{id:copy.id},{});
   copy=result??await loadDocument(publicationId);
  } catch(cause){error=message(cause);}
  finally {busy=false;}
 }
</script>

{#if loading}
 <p role="status">Opening your story…</p>
{:else if !ready}
 <button class="button" on:click={open}>Retry</button>
{:else if locked}
 <h2>{copy?.status==='rejected'?'Story declined':approved?'Your story is on the map':'Your story is awaiting review'}</h2>
 <p>{title}</p>
 {#if copy?.status==='submitted'}<p>Once a reviewer approves your story, refresh the map to see it.</p>{/if}
 <a class="button primary" href="/spot/?map">View map</a>
{:else}
 <p>Name one place. Describe a moment there or what makes it special. Save privately or choose a location and send your story for approval.</p>
 {#if copy?.status==='changes_requested'}<p class="alert">{copy.review_notes || 'Please revise your story and submit again.'}</p>{/if}
 <form on:submit|preventDefault={() => save(true)}>
  <fieldset disabled={busy}>
   <label>Favorite spot<input bind:value={title} maxlength="150" placeholder="A place in Skagit" required /></label>
   <label>Your story<textarea rows="5" bind:value={story} required></textarea></label>
   <div class="row wrap">
    <button class="button" type="button" disabled={!story.trim() || !title.trim()} on:click={() => save(false)}>Save privately</button>
    {#if saved===snapshot}<span role="status">Saved privately</span>{/if}
   </div>
   <h2>Place your spot</h2>
   <p>Tap the map to choose an approximate area. Zoom in for a closer look.</p>
   <EnterLocationMap chosen={point} choose={(lat,lon)=>point=mapLocation(lat,lon,'area')} />
   {#if point}<p role="status">Selected area · {point.latitude}, {point.longitude}</p>{/if}
   <details><summary>Choose a nearby town instead</summary>
    <div class="row wrap">
     {#each [['Anacortes',48.51,-122.61],['Mount Vernon',48.42,-122.33],['Burlington',48.48,-122.33],['Sedro-Woolley',48.50,-122.24],['Concrete',48.54,-121.75],['La Conner',48.39,-122.50]] as town}
      <button type="button" class="button" on:click={() => point=mapLocation(Number(town[1]),Number(town[2]),'area')}>{town[0]}</button>
     {/each}
    </div>
   </details>
   <p>After approval, your byline, place name, story and approximate area will be public. Leave out private details and sensitive locations.</p>
   <button class="button primary" disabled={busy || !point || !story.trim() || !title.trim()}>{busy?'Saving…':'Add to map for review'}</button>
  </fieldset>
 </form>
{/if}
{#if error}<p role="alert" class="alert">{error}</p>{/if}

<style>
 p {font-size:1rem;line-height:1.55;color:#40503e}
 h2 {margin-top:1.5rem}
 textarea {margin-bottom:.65rem;line-height:1.55}
 summary {padding:1rem 0;cursor:pointer}
 .primary {width:100%}
</style>
