<script lang="ts">
 import {beforeNavigate,goto} from '$app/navigation';
 import {onMount,tick} from 'svelte';
 import {session,upsert,api,ApiError,loadDocument,message,saveDocument,stableDocumentId} from '$lib/workspace';
 import type {Draft} from '$lib/types';
 import {mapKey} from '$lib/raft-flow.mjs';
 import {photoTypes,uploadEnterPhoto} from '../enter/photo-upload';
 import {photoMarkdown} from '../enter/story/story-template';
 import type {EnterPhoto} from '../enter/sample-tree';
 import {markdownImages,storyText} from '$lib/markdown.mjs';
 import type {MapLocation} from '$lib/enter-location.mjs';
 import TagEditor from '$lib/TagEditor.svelte';
 import {normalizeTags} from '$lib/content.mjs';
 import AddressPreview from './AddressPreview.svelte';
 import StreetPicker from './StreetPicker.svelte';
 import {activities,activityUrl,workspaceKey} from '$lib/storming-activities.mjs';
 import {eventTree,publicStory} from './event.mjs';
 import {readWorkspaceTree,saveWorkspace} from '../enter/workspaces';

 export let user:number;
 export let storyId='';
 export let item:typeof activities[number];
 const {title:activity,id:workId}=item;
 const favorite=item.slug==='spot';
 let address='',anonymous=false;
 let profileName=$session.profile?.user?.display_name??'';
 let name=profileName;
 async function saveName(value:string){
  if(!value || value===profileName)return;
  const result=await api.call<{display_name:string}>('update_member_profile',{}, {display_name:value});
  if(result?.display_name!==value)throw new Error('Your profile name could not be saved. Please try again.');
  profileName=value;
  session.update(state=>{
   const profile=state.profile;
   if(!profile?.user || profile.user.id!==user)return state;
   return {...state,profile:{...profile,user:{...profile.user,display_name:value}}};
  });
 }
 let tags:string[]=[];
 let photos:EnterPhoto[]=[];
 let picker:HTMLInputElement;
 let uploading=false,photoError='';
 async function addPhoto(){
  const file=picker.files?.[0];
  if(!file || uploading)return;
  picker.value='';
  photoError='';
  uploading=true;
  try{
   const url=await uploadEnterPhoto(file);
   photos=[...photos,{url,description:'Favorite spot in Skagit'}];
  }catch(cause){photoError=message(cause);}
  finally{uploading=false;}
 }
 let writing=false;
 let pending:Promise<void>|null=null;
 let timer:ReturnType<typeof setTimeout>;
 const steps=['Write','Location','Review'];
 let step=0,editingRevision=false;
 let heading:HTMLHeadingElement;
 beforeNavigate(({cancel,willUnload,to,type})=>{
  if(uploading){cancel();return;}
  if(favorite && ready && !locked && !busy && (writing || snapshot!==saved) && !willUnload && to?.url && type==='link'){
   cancel();
   void save(false).then(()=>{if(!error)void goto(to.url);});
   return;
  }
  if (busy || writing || (ready && !locked && snapshot!==saved && (title || story || point || saved)
    && (willUnload || !confirm('Leave without saving your latest changes?')))) cancel();
 });
 async function move(next:number) {
  if (busy) return;
  if ((next>step || favorite) && (writing || snapshot!==saved)) {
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
 $: snapshot=JSON.stringify([title,story,point,address,tags,name,anonymous,photos]);
 $: if(favorite && ready && !locked && !busy && !writing && !error){
  clearTimeout(timer);
  if(snapshot!==saved)timer=setTimeout(()=>void autosave(),400);
 }
 async function autosave(){
  if(busy || writing || locked || snapshot===saved)return;
  writing=true;
  try{await persist();}
  catch(cause){error=message(cause);}
  finally{writing=false;}
 }
 async function find(id:string) {
  try { return await loadDocument(id); }
  catch(cause) { if(cause instanceof ApiError && cause.status===404)return null; throw cause; }
 }
 async function open() {
  loading=true;error='';
  try {
   workspaceId=storyId || await stableDocumentId(workspaceKey(item,user));
   key=mapKey('enter-'+workspaceId+'-'+workId);
   publicationId=await stableDocumentId(key);
   [workspace,copy]=await Promise.all([find(workspaceId),find(publicationId)]);
   if(workspace){
    if(workspace.submitted_by!==user)throw new Error('This story belongs to another account.');
    const tree=readWorkspaceTree(workspace);
    const commit=tree.commits?.find(item=>item.id===workId);
    if(!commit)throw new Error('This Work Set has changed. Open your workspace to review it.');
    title=commit.storyTitle??'';
    story=storyText(commit.storyMarkdown??'');
    point=commit.storyLocation && typeof commit.storyLocation!=='string' && commit.storyLocation.kind==='map'?commit.storyLocation:null;
    if(favorite){
     photos=markdownImages(commit.storyMarkdown??'');
     const data=tree.entries.find(entry=>entry.id===commit.startingEnterId)?.metadata;
     address=typeof data?.address==='string'?data.address:'';
     const legacy=typeof data?.tags==='string'?data.tags.split(','):[];
     tags=normalizeTags([...(commit.storyTags??[]),...legacy]).filter((tag:string)=>tag!=='storming-the-sound');
     anonymous=data?.anonymous===true;
    }
   }
   if(workspace || favorite)saved=JSON.stringify([title,story,point,address,tags,name,anonymous,photos]);
   ready=true;
  } catch(cause){error=message(cause);}
  finally {loading=false;}
 }
 onMount(()=>{
  void open();
  const flush=()=>{if(document.hidden && favorite && ready)void autosave();};
  document.addEventListener('visibilitychange',flush);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',flush);};
 });

 // Capture the values for this revision before the network request. Editing
 // stays enabled while it runs, and the next revision uses its returned ID.
 async function persist(){
  const revision=snapshot;
  if(revision===saved)return;
  const tree=eventTree(title,story,point,new Date().toISOString(),item,tags,photos.map(photoMarkdown));
  const previous=workspace && readWorkspaceTree(workspace);
  const updated=previous ? {...previous,commits:previous.commits?.map(item=>item.id===workId?
   {...item,storyTitle:tree.commits[0].storyTitle,storyMarkdown:tree.commits[0].storyMarkdown,storyLocation:tree.commits[0].storyLocation,...(favorite?{storyTags:tree.commits[0].storyTags}:{})}:item)} : tree;
  if(favorite){
   const commit=updated.commits?.find(c=>c.id===workId);
   if(commit){
    const previousUploads=commit.storyUploads??[];
    commit.storyUploads=[...previousUploads,...photos.filter(photo=>!previousUploads.some(item=>item.url===photo.url))];
   }
   const root=updated.commits?.find(c=>c.id===workId)?.startingEnterId;
   updated.entries=updated.entries.map(entry=>{
    if(entry.id!==root)return entry;
    const metadata={...entry.metadata};
    delete metadata.tags;
    return {...entry,metadata:{...metadata,address,anonymous}};
   });
  }
  pending=saveName(favorite?name.trim():'').then(()=>saveWorkspace(activity,updated,workspace,workspaceId)).then(result=>{
   workspace=result;
   saved=revision;
  });
  try{await pending;}finally{pending=null;}
 }

 async function save(submit:boolean) {
  if(busy || locked || !ready)return;
  clearTimeout(timer);
  busy=true;error='';
  try {
   if(pending)await pending;
   await persist();
   const payload=submit?publicStory(eventTree(title,story,point,new Date().toISOString(),item,tags,photos.map(photoMarkdown)).commits[0],key):null;
   if(!payload)return;
   await api.call('experiment_workspace_ready');
   const current=await find(publicationId);
   if(current && !['draft','changes_requested'].includes(current.status)){copy=current;return;}
   if(favorite)Object.assign(payload.meta,{spot_anonymous:anonymous});
   copy=await saveDocument(payload,current,publicationId);
   if(favorite && copy.author!==(anonymous?'Anonymous':profileName)){
    throw new Error('Your byline could not be confirmed. The story was not submitted.');
   }
   const result=await api.call<Draft>('content_submit',{id:copy.id},{});
   copy=result??await loadDocument(publicationId);
   upsert(copy);
  } catch(cause){error=message(cause);}
  finally {busy=false;}
 }
</script>

{#if loading}
 <p role="status">Opening your story…</p>
{:else if !ready}
 <button class="button" on:click={open}>Retry</button>
{:else if locked || (copy?.status==='changes_requested' && !editingRevision)}
 <p class="review-status">{copy?.status==='rejected'?'Story declined':copy?.status==='changes_requested'?'Changes requested':approved?'Your story is on the map':'Your story is awaiting review'}</p>
 <article class="reading" aria-labelledby="story-title">
  <h1 id="story-title">{title || copy?.title}</h1>
  {#if copy?.author}<p class="byline">By {copy.author}</p>{/if}
  {#each photos as photo}
   <img class="spot-photo" src={photo.url} alt={photo.description} />
  {/each}
  <p class="prose">{story}</p>
 </article>
 {#if copy?.status==='changes_requested'}
  <p>{copy.review_notes || 'Please revise your story and submit again.'}</p>
  <button class="button" on:click={()=>editingRevision=true}>Edit story</button>
 {/if}
 {#if copy?.status==='submitted'}<p>Once a reviewer approves your story, refresh the map to see it.</p>{/if}
 <div class="row wrap">
  <button class="button primary" on:click={()=>goto(activityUrl(item,crypto.randomUUID()))}>{item.slug==='experience'?'Add Another Experience':'Add Another Spot'}</button>
  <a class="button" href="/spot/?map">View map</a>
 </div>
{:else}
 <div class="row between status">
  <strong>Step {step+1} of {steps.length} · {steps[step]}</strong>
  <span role="status">{busy || writing?'Saving…':saved===snapshot && workspace?(favorite?'Saved':'Saved privately'):''}</span>
 </div>
 <progress aria-label="Story progress" value={step+1} max={steps.length}></progress>
 <h1 bind:this={heading} tabindex="-1">{step===0 ? activity : step===1 ? (favorite?'Place your spot':'Choose a location') : 'Review your story'}</h1>
 {#if copy?.status==='changes_requested'}<p class="alert">{copy.review_notes || 'Please revise your story and submit again.'}</p>{/if}
 <fieldset disabled={busy} on:input={()=>{if(favorite)error='';}}>
  {#if step===0}
   <p>{item.prompt}</p>
   {#if favorite}
    <input hidden type="file" accept={photoTypes.join(',')} bind:this={picker} on:change={addPhoto} />
    <button type="button" class="button" disabled={uploading} on:click={()=>picker.click()}>{uploading?'Uploading…':'Add Photo'}</button>
    <p class="fine">Optional · JPG, PNG or WebP up to 5 MB. Anyone with the photo link can view it.</p>
    {#if photoError}<p class="alert" role="alert">{photoError}</p>{/if}
    {#each photos as photo,i}
     <img class="spot-photo" src={photo.url} alt={photo.description} />
     <button type="button" class="text-button" on:click={()=>photos=photos.filter((_,index)=>index!==i)}>Remove from story</button>
    {/each}
   {/if}
   <label>{item.field}<input bind:value={title} maxlength="150" placeholder={item.placeholder} required /></label>
   <label>{favorite?'Name a personal moment you enjoyed at this place.':'Your story'}<textarea rows="5" bind:value={story} required></textarea></label>
  {:else if step===1}
   {#if favorite}
    <AddressPreview bind:point bind:address />
   {:else}
   <p>{item.slug==='experience'?'Choose the event area or a place connected to your story.':'Choose a town or tap the street map.'} Only an approximate area is saved.</p>
   <StreetPicker bind:point />
   {/if}
  {:else}
   <article>
    <div class="row between"><h2>{title}</h2><button class="button" on:click={()=>move(0)}>Edit story</button></div>
    <p class="story">{story}</p>
    {#each photos as photo}
     <img class="spot-photo" src={photo.url} alt={photo.description} />
    {/each}
    <div class="row between"><span>Approximate area<br />{point?.latitude}, {point?.longitude}</span><button class="button" on:click={()=>move(1)}>Edit location</button></div>
   </article>
   {#if favorite}
    <section aria-labelledby="spot-data-heading">
     <h2 id="spot-data-heading">Add More Data <span class="fine">(optional)</span></h2>
     <TagEditor bind:tags disabled={busy} />
     <label>Your name<input type="text" autocomplete="name" maxlength="100" bind:value={name} /></label>
     <label class="anonymous"><input type="checkbox" bind:checked={anonymous} /> Anonymous</label>
     <p class="fine">Your name updates your profile. Anonymous hides your name on this story only. Site admins can still see your account.</p>
    </section>
   {/if}
   {#if favorite}<p>By {anonymous?'Anonymous':name.trim() || profileName}</p>{/if}
   <p>After approval, your byline, title, story{photos.length?", photos":""}{favorite && tags.length?", tags":""} and approximate area will be public. Leave out private details and sensitive locations.</p>
  {/if}
  <div class="actions">
   {#if step===0}
    <a class="button" href="/spot/">Back</a>
   {:else}
    <button class="button" on:click={()=>move(step-1)}>Back</button>
   {/if}
   {#if step<2}
    <button class="button primary" disabled={uploading || !title.trim() || !story.trim() || (step===1 && !point)}
     on:click={()=>move(step+1)}>Next · {steps[step+1]} →</button>
   {:else}
    <button class="button primary" disabled={!point} on:click={()=>save(true)}>Add to map for review</button>
   {/if}
  </div>
  {#if !favorite && step<2}
   <button class="text-button save" disabled={uploading || !title.trim() || !story.trim() || saved===snapshot} on:click={()=>save(false)}>Save privately</button>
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
 .review-status {font-size:.925rem;font-weight:600;color:#315a42}
 .reading {margin:1rem 0;padding:clamp(1rem,5vw,2rem);border-top:4px solid #527656;overflow-wrap:anywhere}
 .reading h1 {font:600 clamp(1.8rem,6vw,2.5rem)/1.15 var(--serif);margin:0;color:#203e29}
 .reading .byline {font-size:.95rem;margin:.5rem 0 0}
 .reading .prose {white-space:pre-wrap;font:1.2rem/1.65 var(--serif);color:#27372b;border-top:1px solid var(--line);padding-top:1rem;margin:1rem 0 0}
 #spot-data-heading {margin-top:1.25rem}
 .anonymous {display:flex;align-items:center;gap:.6rem;min-height:44px}
 .anonymous input {width:1.25rem;height:1.25rem;margin:0}
 .spot-photo {display:block;width:100%;max-height:32dvh;object-fit:contain;margin:.7rem 0;border-radius:.8rem}
 .story {white-space:pre-wrap;max-height:32dvh;overflow:auto;padding:.75rem 0;border-block:1px solid var(--line)}
 .actions {display:grid;grid-template-columns:auto 1fr;gap:.6rem;margin-top:1rem}
 .save {min-height:44px;font-size:.925rem}
 .button {padding-inline:.8rem;text-align:center}
</style>
