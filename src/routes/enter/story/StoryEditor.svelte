<script lang="ts">
 import {photoStep, answerSource, assembleStory, storyQuestions, storyStart, storyFields, storyReady} from '$lib/story-title.mjs';
 import { goto } from '$app/navigation';
 import { mapKey } from '$lib/raft-flow.mjs';
 import { onMount, tick } from 'svelte';
 import EnterLocationWidget from '$lib/EnterLocationWidget.svelte';
 import TagEditor from '$lib/TagEditor.svelte';
 import { locationLabel, type EnterLocation } from '$lib/enter-location.mjs';
 import { storyLocationRequest, type StoryPrecision } from '$lib/story-location.mjs';
 import StoryPhotos from './StoryPhotos.svelte';
 import StoryReference from './StoryReference.svelte';
 import { getBranch } from '../entry-status';
 import { enterName } from '../task/tasks';
 import { useAutosave } from '../autosave';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { readSections, addSection } from '$lib/story-sections.mjs';
 import type { EnterPhoto } from '../sample-tree';
 import { photoMarkdown } from './story-template';
 import type { Draft } from '$lib/types';
 import { api, ApiError, documents, loadDocument, message, saveDocument, stableDocumentId, upsert } from '$lib/workspace';
 import { getVisibleEntries, saveWorkspace, type WorkCommit, type WorkspaceTree } from '../workspaces';

 export let draft: Draft;
 export let tree: WorkspaceTree;
 export let commit: WorkCommit;
 export let origin: string;
 export let back: string;
 let titleInput: HTMLInputElement;
 let editor: HTMLTextAreaElement;
 let publishDialog: HTMLDialogElement;
 let publishing = false;
 let publishError = '';
 $: locationRequest = storyLocationRequest(location, precision);
 const publicationKey = mapKey('enter-' + draft.revision.document_id + '-' + commit.id);
 $: publication = $documents.find(item => item.meta?.experiment_id === publicationKey);
 onMount(() => {
  void stableDocumentId(publicationKey).then(loadDocument).catch(() => {
   // The submission path checks the server again before creating a copy.
  });
 });
 $: canSubmit = !publication || ['draft', 'changes_requested'].includes(publication.status);
 function openPublish() {
  publishError = '';
  if (ready) publishDialog.showModal();
 }

 async function submitStory() {
  if (publishing || !ready || !locationRequest) return;
  const request = locationRequest;
  publishing = true;
  publishError = '';
  let current: Draft | undefined;
  try {
   if (!await autosave.flush()) return;
   await api.call('experiment_workspace_ready');
   const id = await stableDocumentId(publicationKey);
   try {
    current = await loadDocument(id);
   } catch (cause) {
    if (!(cause instanceof ApiError) || cause.status !== 404) throw cause;
   }
   if (!current || ['draft', 'changes_requested'].includes(current.status)) {
    const copy = await saveDocument({
     doc_type: 'experiment', title: title.trim(), body_md: '', tags: JSON.stringify(tags),
     meta: {
      journey_version: 1, experiment_id: publicationKey, experiment_status: 'completed',
      story_markdown: markdown.trim(), private_story_location: request
     }
    }, current ?? null, id);
    const submitted = await api.call<Draft>('content_submit', { id: copy.id }, {});
    if (submitted) upsert(submitted);
    else await loadDocument(id);
   } else if (!['submitted', 'approved', 'deployed'].includes(current.status)) {
    throw new Error('This story can’t be submitted in its current review status.');
   }
   publishDialog.close();
   await goto('/enter/story/thanks/');
  } catch (cause) {
   publishError = message(cause);
  } finally {
   publishing = false;
  }
 }

 const branch = getBranch(getVisibleEntries(tree.entries, new Set(tree.trashedIds)), commit.startingEnterId);
 const entries = new Map(branch.map(entry => [entry.id, entry]));
 const workItems = commit.results.flatMap(result => {
  const entry = entries.get(result.entryId);
  if (!entry) return [];
  const parent = entry.parentId === null ? undefined : entries.get(entry.parentId);
  return [{entry, result, parent: parent && enterName(parent)}];
 });
 const tasks = workItems.filter(item => item.result.status === 'done');
 const photoItems = workItems.length ? workItems : branch.map(entry => ({entry, result:undefined}));
 let picker: StoryReference;
 let view = 'Preview';
 let reading: HTMLElement;
 async function show(next:string) {
  view = next;
  await tick();
  reading.scrollIntoView({block:'start'});
 }

 const startingEnter = tree.entries.find(entry => entry.id === commit.startingEnterId);
 const initial = storyFields(commit);
 let title = initial.title;
 let markdown = initial.body;
 $: ready = storyReady(title, markdown);
 let location: EnterLocation = commit.storyLocation ?? startingEnter?.location ?? '';
 let precision: StoryPrecision = commit.storyPrecision ?? 'area';
 let tags = [...(commit.storyTags ?? startingEnter?.tags ?? [])];
 let guide: WorkCommit['storyGuide'] = storyStart(commit);
 let focusTarget: HTMLElement;
 let saving = false;
 let error = '';

 let sections = readSections(markdown);
 let editing = -1;
 let uploads = commit.storyUploads ?? [];
 let uploading = false;
 $: inline = guide ? Object.entries(guide.photos ?? {}).flatMap(([key,items]) => Number(key) === photoStep ? [] : items)
  : sections.flatMap(section => section.index === photoStep ? [] : section.photos);
 let answer = '';
 let photos: EnterPhoto[] = [];
 let undo: {text:string; photos:EnterPhoto[]} | undefined;
 $: step = guide ? guide.step : sections[editing]?.index;
 $: question = storyQuestions[step];
 $: inQuestion = !!guide || editing >= 0;
 $: missing = storyQuestions.map((item,index) => ({...item,index}))
  .filter(item => !sections.some(section => section.index === item.index && section.source));

 function loadAnswer() {
  undo = undefined;
  if (guide) {
   answer = guide.answers[guide.step] ?? '';
   photos = guide.photos?.[guide.step] ?? [];
  } else {
   const section = sections[editing];
   answer = section.source ? section.text : storyQuestions[section.index]?.starter ?? '';
   photos = section.photos;
  }
 }
 if (guide) loadAnswer();

 function updateAnswer(value:string, items:EnterPhoto[]) {
  answer = value;
  photos = items;
  if (guide) {
   if (guide.step !== photoStep) guide.answers[guide.step] = value;
   guide.photos = {...guide.photos, [guide.step]:items};
  } else {
   const index = sections[editing].index;
   const source = answerSource(index, value, items.map(photoMarkdown));
   sections[editing] = {index, source, text:value, photos:items};
   markdown = sections.map(section => section.source).filter(Boolean).join('\n\n');
  }
 }

 function insert(text:string, items:EnterPhoto[]) {
  undo = {text:answer, photos};
  const position = answer === question?.starter && text ? 0 : editor.selectionEnd;
  if (text && answer === question?.starter) answer = '';
  const value = text ? [answer.slice(0,position), text, answer.slice(position)].filter(Boolean).join('\n\n') : answer;
  const combined = [...new Map([...photos, ...items].map(item => [item.url,item])).values()];
  updateAnswer(value, combined);
  editor.focus();
  const end = position + (text && position ? 2 : 0) + text.length;
  void tick().then(() => editor.setSelectionRange(end, end));
 }

 async function focusHeading() {
  await tick();
  focusTarget.focus({preventScroll:true});
  focusTarget.scrollIntoView({block:'start'});
 }
 function editSection(position:number) {
  editing = position;
  loadAnswer();
  void focusHeading();
 }
 function addAnswer(index:number) {
  sections = addSection(sections, index);
  editSection(sections.findIndex(section => section.index === index));
 }
 async function finishEdit() {
  const position = editing;
  editing = -1;
  sections = sections.filter(section => section.source);
  await tick();
  const target = document.getElementById('edit-section-' + position) ?? focusTarget;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
 }
 function move(direction: number) {
  if (!guide) return;
  const next = guide.step + direction;
  if (next === photoStep + 1) {
   const images = Object.fromEntries(Object.entries(guide.photos ?? {}).map(([key, items]) => [key, items.map(photoMarkdown)]));
   const attached = new Set(inline.map(photo => photo.url));
   images[photoStep] = (guide.photos?.[photoStep] ?? []).filter(photo => !attached.has(photo.url)).map(photoMarkdown);
   markdown = assembleStory(guide.answers, images);
   sections = readSections(markdown);
   guide = null;
  } else {
   guide = {...guide, step:next};
   loadAnswer();
  }
  void focusHeading();
 }

 // Keep unfinished answers separate from story content used by maps and exports.
 const fields = (progress: WorkCommit['storyGuide'], name: string, body: string, place: EnterLocation, accuracy: StoryPrecision, labels: string[]) =>
  progress ? {storyGuide: progress} : {storyGuide: null, storyTitle: name.trim(), storyMarkdown: body, storyLocation: place, storyPrecision: accuracy, storyTags: labels};
 let savedStory = JSON.stringify({...fields(guide, title, markdown, location, precision, tags), storyUploads: uploads});
 $: story = {...fields(guide, title, markdown, location, precision, tags), storyUploads: uploads};
 $: snapshot = JSON.stringify(story);
 $: dirty = snapshot !== savedStory;
 const autosave = useAutosave(() => snapshot !== savedStory, save);
 $: autosave.schedule(dirty, !!error);

 async function save() {
  const submitted = snapshot;
  const updated = {
   ...tree,
   commits: tree.commits?.map(item => item.id === commit.id ? { ...item, ...story } : item)
  };

  saving = true;
  error = '';
  try {
   draft = await saveWorkspace(draft.title, updated, draft, draft.revision.document_id);
   tree = updated;
   savedStory = submitted;
   await tick();
   return true;
  } catch (cause) {
   error = cause instanceof ApiError && cause.status === 409
    ? 'A newer workspace version was saved elsewhere. Your story edits are still here.'
    : message(cause);
   return false;
  } finally {
   saving = false;
  }
 }
</script>

<div class="row wrap between story-actions" class:compact={!inQuestion}>
 {#if inQuestion && step >= 0}<strong>Page {step + 1} of {photoStep + 1}</strong>{/if}
 <p class="fine" role="status">{saving ? 'Saving…' : error ? 'Changes could not be saved' : dirty ? 'Saving soon…' : 'Saved'}</p>
 {#if error}<button type="button" class="button" on:click={() => autosave.flush()}>Retry save</button>{/if}
</div>
{#if error}<p class="alert" role="alert">{error}</p>{/if}

{#if inQuestion}
 {#if guide}
  <div class="progress" aria-hidden="true">
   {#each Array(photoStep + 1) as _, index}<span class:filled={index <= step}></span>{/each}
  </div>
 {/if}
 {#key step}
  <section class="question">
   {#if step === photoStep}
    <h1 tabindex="-1" bind:this={focusTarget}>Photos</h1>
    <StoryPhotos {draft} {origin} tasks={photoItems} {inline} selected={photos} bind:uploads bind:uploading change={items => updateAnswer(answer,items)} />
   {:else}
   <div class="phase">{question?.phase ?? 'Your story'}</div>
   <h1 tabindex="-1" bind:this={focusTarget} id="question">{question?.question ?? 'What else would you like to share?'}</h1>
   <textarea aria-labelledby="question" bind:this={editor} value={answer}
    on:input={event => { undo = undefined; updateAnswer(event.currentTarget.value, photos); }}></textarea>
   {#each photos as photo, i}
    <div class="row attachment">
     <img src={photo.url} alt={photo.description} />
     <button class="button" on:click={() => { undo = undefined; updateAnswer(answer, photos.filter((_, j) => j !== i)); }}>Remove photo</button>
    </div>
   {/each}
   {#if tasks.length}
    <button class="button" on:click={() => picker.open()}>＋ From {tasks.length} completed {tasks.length === 1 ? 'task' : 'tasks'}</button>
   {/if}
   {#if undo}<button class="button" on:click={() => { if (undo) updateAnswer(undo.text, undo.photos); undo = undefined; }}>Undo insert</button>{/if}
   {/if}
   <div class="controls">
    {#if guide}
     {#if step === 0}
      <a class="button" href={back}>← Back</a>
     {:else}
      <button class="button" disabled={uploading} on:click={() => move(-1)}>← Back</button>
     {/if}
     <button class="button primary" disabled={uploading} on:click={() => move(1)}>{step === photoStep ? 'Preview story' : 'Next'} →</button>
    {:else}
     <button class="button primary" disabled={uploading} on:click={finishEdit}>Back to preview</button>
    {/if}
   </div>
   {#if step !== photoStep && (guide || !sections[editing]?.source)}<p class="hint">Edit or replace the starter text. Unchanged lines won’t appear in your draft.</p>{/if}
  </section>
 {/key}
 <StoryReference bind:this={picker} {draft} {tasks} {origin} {insert} />
{:else}
<div class="panel composer">
 <nav aria-label="Story view" tabindex="-1" bind:this={focusTarget}>
  {#each ['Preview','Review'] as mode}
   <button class="button" class:primary={view === mode} aria-pressed={view === mode} on:click={() => show(mode)}>{mode}</button>
  {/each}
 </nav>
 {#if view === 'Preview'}
  <article class="story-preview" bind:this={reading}>
   <input aria-label="Story title" placeholder="Add a title…" bind:this={titleInput} bind:value={title} />
   {#each sections as section, i}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <section class="passage" on:click={event => {
     if (event.target instanceof Element && !event.target.closest('a,button') && !window.getSelection()?.toString()) editSection(i);
    }}>
     <button id={'edit-section-'+i} class="button edit" aria-label={'Edit ' + (section.index === photoStep ? 'photos' : storyQuestions[section.index]?.heading ?? 'story introduction')} on:click={() => editSection(i)}>Edit</button>
     {@html renderMarkdown(section.source)}
    </section>
   {/each}
   {#if !sections.some(section => section.index === photoStep)}
    <button class="button add" on:click={() => addAnswer(photoStep)}>＋ Add photos</button>
   {/if}
   {#if missing.length}
    <details open={!sections.length}>
     <summary>{sections.length ? 'Add another answer' : 'Choose a question to start your story'}</summary>
     {#each missing as item}
      <button class="button add" on:click={() => addAnswer(item.index)}>{item.index+1}. {item.question}</button>
     {/each}
    </details>
   {/if}
  </article>
 {:else if view === 'Review'}
  <section bind:this={reading} class="story-details" aria-label="Story location and tags">
   {#if !title.trim()}<button class="button" on:click={async () => {await show('Preview'); titleInput.focus();}}>Add a required title</button>{:else}<h2>{title}</h2>{/if}
   {#if !markdown.trim()}<button class="button" on:click={() => show('Preview')}>Add an answer</button>{/if}
   <h2>Location</h2>
   <EnterLocationWidget bind:location namedOnly />
   <label>Public map precision
    <select bind:value={precision}>
     <option value="area">Approximate area</option>
     <option value="nearby">Nearby intersection</option>
     <option value="exact">Exact location</option>
    </select>
   </label>
   <h2>Tags</h2>
   <TagEditor bind:tags />
   <div class="row wrap story-publish" aria-label="Publish story">
    {#if canSubmit}
     {#if publication?.status === 'changes_requested' && typeof publication.review_notes === 'string' && publication.review_notes.trim()}
      <p><strong>Changes requested</strong> {publication.review_notes}</p>
     {/if}
     <button type="button" class="button primary" aria-haspopup="dialog" disabled={!ready || publishing} on:click={openPublish}>Publish</button>
    {:else}
     <p role="status">{publication?.status === 'deployed' ? 'Published' : publication?.status === 'rejected' ? 'Publication declined' : 'Submitted for map review'}</p>
    {/if}
   </div>
  </section>
 {/if}
</div>

<dialog class="modal" bind:this={publishDialog} aria-labelledby="publish-heading" on:cancel={event => { if (publishing) event.preventDefault(); }}>
 <form on:submit|preventDefault={submitStory}>
  <h2 id="publish-heading">Publish “{title.trim()}”</h2>
  <p>Submit your story and tags for review. A reviewer will verify the location before it appears on the map.</p>
  {#if locationRequest}
   <p><strong>Location for review</strong> {locationLabel(location)}</p>
   <p><strong>Public map precision</strong> {precision === 'area' ? 'Approximate area' : precision === 'nearby' ? 'Nearby intersection' : 'Exact location'}</p>
  {:else}
   <p>Add a street address or cross streets in the story’s Location section.</p>
  {/if}
  {#if publishError || error}<p class="alert" role="alert">{publishError || error}</p>{/if}
  <div class="row wrap">
   <button class="button primary" disabled={publishing || !ready || !locationRequest}>{publishing ? 'Submitting…' : 'Submit for review'}</button>
   <button type="button" class="button" disabled={publishing} on:click={() => publishDialog.close()}>Cancel</button>
  </div>
 </form>
</dialog>
{/if}

<style>
 .story-actions { margin-top:1rem; }
 .story-actions.compact { margin-top:.25rem; }
 .progress { display:flex; gap:.4rem; margin:.5rem 0 1.5rem; }
 .progress span { flex:1; height:5px; border-radius:4px; background:var(--line); }
 .progress .filled { background:#426044; }
 h1 { scroll-margin-top:3rem; }
 .phase { color:#426044; font-size:.8rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; margin-bottom:.6rem; }
 .question h1 { font-size:clamp(1.85rem,6vw,2.5rem); letter-spacing:-.03em; }
 .question p { font-size:1rem; line-height:1.5; color:#505e50; }
 .question textarea { display:block; background:#fffefa; padding:1rem; border:1px solid var(--line); height:clamp(10rem,30dvh,20rem); }
 .controls { display:flex; justify-content:space-between; gap:.5rem; flex-wrap:wrap; margin:1rem 0; }
 .controls .button { font-size:.9rem; min-height:48px; padding-inline:.9rem; }
 .question .hint { font-size:.875rem; }

 dialog { max-height: calc(100dvh - 2rem); overflow: auto; }
 dialog .row { margin-top: 1rem; }
 .story-publish { margin-top: 1rem; }
 .story-actions p { margin:0 0 .4rem; }
 .composer { overflow-wrap:anywhere; padding:clamp(.6rem,3vw,1.5rem); }
 nav { position:sticky; top:0; z-index:2; background:#fffefa; display:grid; grid-template-columns:repeat(2,1fr); gap:.25rem; padding:.5rem 0; }
 .composer button { font-size:.875rem; min-height:44px; padding-inline:.5rem; white-space:normal; }
 input,textarea { width:100%; color:inherit; border:none; padding:.6rem .25rem; background:transparent; }
 input { font-family:inherit; font-size:1.35rem; font-weight:650; }
 textarea { font:inherit; font-size:1.05rem; line-height:1.65; height:clamp(10rem,40dvh,30rem); resize:vertical; margin-bottom:.5rem; }
 .story-details,article { scroll-margin-top:5rem; }
 .story-details h2 { margin:1rem 0 .5rem; font-size:1.1rem; }
 .passage { cursor:pointer; border-top:1px solid var(--line); padding:1rem 0; display:flow-root; }
 .passage :global(h2) { font-size:1.45rem; padding-top:.4rem; }
 .passage :global(p) { font-size:1rem; color:var(--ink); }
 .edit { float:right; margin:0 0 .5rem .75rem; }
 .attachment img { width:5rem; height:4rem; object-fit:cover; }
 .question button,summary { min-height:44px; }
 summary { cursor:pointer; padding:.8rem 0; font-weight:600; }
 .add { display:block; width:100%; text-align:left; margin:.5rem 0; }
 .story-preview :global(img) { display:block; max-width:100%; max-height:32rem; object-fit:contain; border-radius:6px; }
</style>
