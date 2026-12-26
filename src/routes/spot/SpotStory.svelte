<script lang="ts">
 import {beforeNavigate} from '$app/navigation';
 import {onMount,tick} from 'svelte';
 import {api,ApiError,loadDocument,message,saveDocument,stableDocumentId} from '$lib/workspace';
 import type {Draft} from '$lib/types';
 import {mapKey} from '$lib/raft-flow.mjs';
 import {storyText} from '$lib/markdown.mjs';
 import type {MapLocation} from '$lib/enter-location.mjs';
 import StreetPicker from './StreetPicker.svelte';
 import {activities,workspaceKey} from '$lib/storming-activities.mjs';
 import {eventTree,publicStory} from './event.mjs';
 import {readWorkspaceTree,saveWorkspace} from '../enter/workspaces';

 export let user:number;
 export let item:typeof activities[number];
 const {title:activity,id:workId}=item;
 const steps=['Write','Location','Review'];
 let step=0;
 let heading:HTMLHeadingElement;
 beforeNavigate(({cancel,willUnload})=>{
  if (busy || (ready && !locked && snapshot!==saved && (title || story || point || saved)
    && (willUnload || !confirm('Leave without saving your latest changes?')))) cancel();
 });
 async function move(next:number) {
  if (busy) return;
  if (next>step && snapshot!==saved) {
   await save(false);
   if (error) return;
  }
  error='';
  step=next;
  await tick();
  heading.focus({preventScroll:true});
  window.scrollTo(0,0);
 }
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
   workspaceId=await stableDocumentId(workspaceKey(item,user));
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
   const tree=eventTree(title,story,point,new Date().toISOString(),item);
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
 <div class="row between status">
  <strong>Step {step+1} of {steps.length} · {steps[step]}</strong>
  <span role="status">{busy?'Saving…':saved===snapshot?'Saved privately':''}</span>
 </div>
 <progress aria-label="Story progress" value={step+1} max={steps.length}></progress>
 <h1 bind:this={heading} tabindex="-1">{step===0 ? activity : step===1 ? 'Choose a location' : 'Review your story'}</h1>
 {#if copy?.status==='changes_requested'}<p class="alert">{copy.review_notes || 'Please revise your story and submit again.'}</p>{/if}
 <fieldset disabled={busy}>
  {#if step===0}
   <p>{item.prompt}</p>
   <label>{item.field}<input bind:value={title} maxlength="150" placeholder={item.placeholder} required /></label>
   <label>Your story<textarea rows="5" bind:value={story} required></textarea></label>
  {:else if step===1}
   <p>{item.slug==='experience'?'Choose the event area or a place connected to your story.':'Choose a town or tap the street map.'} Only an approximate area is saved.</p>
   <StreetPicker bind:point />
  {:else}
   <article>
    <div class="row between"><h2>{title}</h2><button class="button" on:click={()=>move(0)}>Edit story</button></div>
    <p class="story">{story}</p>
    <div class="row between"><span>Approximate area<br />{point?.latitude}, {point?.longitude}</span><button class="button" on:click={()=>move(1)}>Edit location</button></div>
   </article>
   <p>After approval, your byline, title, story and approximate area will be public. Leave out private details and sensitive locations.</p>
  {/if}
  <div class="actions">
   {#if step===0}
    <a class="button" href="/spot/">Back</a>
   {:else}
    <button class="button" on:click={()=>move(step-1)}>Back</button>
   {/if}
   {#if step<2}
    <button class="button primary" disabled={!title.trim() || !story.trim() || (step===1 && !point)}
     on:click={()=>move(step+1)}>Next · {steps[step+1]} →</button>
   {:else}
    <button class="button primary" disabled={!point} on:click={()=>save(true)}>Add to map for review</button>
   {/if}
  </div>
  {#if step<2}
   <button class="text-button save" disabled={!title.trim() || !story.trim() || saved===snapshot} on:click={()=>save(false)}>Save privately</button>
  {/if}
 </fieldset>
{/if}
{#if error}<p role="alert" class="alert">{error}</p>{/if}

<style>
 h1 {font-size:clamp(1.75rem,6vw,2.25rem);letter-spacing:-.03em;margin:.8rem 0}
 h2 {font-size:1.45rem;min-width:0;margin:0}
 .status {font-size:.85rem;margin:.5rem 0;color:#35533a}
 progress {width:100%;height:.45rem;display:block;appearance:none;border:0;border-radius:1rem;overflow:hidden;background:#dce5d7;accent-color:#315a42}
 progress::-webkit-progress-bar {background:#dce5d7}
 progress::-webkit-progress-value {background:#315a42}
 p {font-size:1rem;line-height:1.5;color:#40503e;margin:.65rem 0}
 label {margin:.9rem 0}
 textarea {line-height:1.5;display:block}
 article {padding:1rem;border:1px solid var(--line);border-radius:1rem;background:#fffefa}
 .story {white-space:pre-wrap;max-height:32dvh;overflow:auto;padding:.75rem 0;border-block:1px solid var(--line)}
 .actions {display:grid;grid-template-columns:auto 1fr;gap:.6rem;margin-top:1rem}
 .save {min-height:44px;font-size:.925rem}
 .button {padding-inline:.8rem;text-align:center}
</style>
