<script lang="ts">
 import { goto } from '$app/navigation';
 import { useAutosave } from '../enter/autosave';
 import { tick } from 'svelte';
 import { message } from '$lib/workspace';
 import { renderMarkdown } from '$lib/markdown.mjs';
 import { washingtonDate } from '$lib/timesheet.mjs';
 import { prompts, type Prompt } from '../enter/reflections';
 import type { Entry } from '../enter/sample-tree';
 import SubtaskPhotos from '../enter/task/SubtaskPhotos.svelte';
 import { enterName } from '../enter/task/tasks';
 import type { TaskEdit } from './commitments';

 export let entry: Entry;
 export let anchor: string;
 export let workSetHref: string;
 export let persist: (edit:TaskEdit) => Promise<void>;
 export let busy: boolean;

 let dialog: HTMLDialogElement;
 let input: HTMLTextAreaElement;
 let prompt: Prompt | null = null;
 let value = '', error = '', actionError = '';
 let preview = false;
 $: done = entry.status === 'Completed';
 $: research = entry.md_body ?? entry.body_md ?? '';

 let notes = entry.md_body ?? entry.body_md ?? '';
 let noteError = '';
 let savingNotes = false;
 $: dirty = notes !== research;

 let leaving = false;
 const autosave = useAutosave(() => !done && notes !== research, saveNotes);
 $: autosave.schedule(!done && !busy && notes !== research, !!noteError);

 async function saveNotes() {
  if (busy) return false;
  savingNotes = true;
  noteError = '';
  try {
   await persist({kind:'notes',value:notes});
   // Wait for the new workspace revision before flushing further edits.
   await tick();
   return true;
  } catch (cause) {
   noteError = message(cause);
   return false;
  } finally { savingNotes = false; }
 }

 async function finish(changeStatus:boolean) {
  if (leaving) return;
  leaving = true;
  actionError = '';
  const reopening = changeStatus && done;
  try {
   if (!await autosave.flush()) return;
   if (changeStatus) {
    await persist({kind:'status',done:!reopening,date:washingtonDate()});
    preview = false;
   }
   if (!reopening) await goto(workSetHref);
  } catch (cause) { actionError = message(cause); }
  finally { leaving = false; }
 }

 async function open(selected: Prompt) {
  prompt = selected;
  value = entry.metadata?.reflections?.[selected.label] ?? '';
  error = '';
  await tick();
  dialog.showModal();
  input?.focus();
 }

 async function save(clear = false) {
  if (busy || done || !prompt || (!clear && !value.trim())) return;
  error = '';
  try {
   await persist({kind:'reflection',key:prompt.label,value:clear ? '' : value});
   dialog.close();
  } catch (cause) { error = message(cause); }
 }

</script>

<section class="sub" id={anchor} aria-labelledby={anchor+'-name'}>
 <div class="row between wrap">
  <h1 id={anchor+'-name'}>{enterName(entry)}
   {#if done}<span>✓ Completed</span>{:else if entry.status==='Pending'}<span>Postponed</span>{/if}
  </h1>
 </div>
 <div class="research">
  <div class="row between wrap">
   <h2 id={anchor+'-notes'}>Research Notes</h2>
   {#if !done}
    <button class="text-button" type="button" on:click={()=>preview=!preview}>{preview?'Edit':'Preview'}</button>
   {/if}
  </div>
  {#if done || preview}
   {#if notes.trim()}<div class="invitation-body note">{@html renderMarkdown(notes)}</div>{:else}<p>No research notes yet.</p>{/if}
  {:else}
   <textarea rows="10" aria-labelledby={anchor+'-notes'} bind:value={notes} readonly={leaving} on:input={()=>noteError=''}
    placeholder="Record observations, questions and links…"></textarea>
  {/if}
  {#if !done}
   <div class="row wrap save-row">
    <span class="fine" role="status">{savingNotes?'Saving…':dirty?'Unsaved changes':notes?'Notes saved':'Notes save automatically · Markdown supported'}</span>
    {#if noteError}<button type="button" class="button small" disabled={busy} on:click={()=>autosave.flush()}>Retry save</button>{/if}
   </div>
  {/if}
  {#if noteError}<p role="alert" class="alert">{noteError}</p>{/if}
 </div>
 <div class="controls">
  <div class="prompts">
   {#each prompts as item}
    {@const saved = !!entry.metadata?.reflections?.[item.label]?.trim()}
    <button type="button" class="prompt" class:filled={saved} disabled={busy || (done && !saved)}
     aria-label={item.label+' · '+enterName(entry)+(saved?' · saved':'')} aria-haspopup="dialog" on:click={() => open(item)}>
     <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d={saved?'M5 12l4 4L19 6':item.icon}/></svg>
     {item.label}
    </button>
   {/each}
  </div>
 </div>
 <SubtaskPhotos {entry} readonly={done} persist={photo => persist({kind:'photo',photo})}/>
 <div class="finish">
  {#if actionError}<p class="alert" role="alert">{actionError}</p>{/if}
  <button class="button action" type="button" disabled={leaving || (busy && !savingNotes)} on:click={()=>finish(false)}>Done</button>
  <button class="button primary" type="button" disabled={leaving || (busy && !savingNotes)} on:click={()=>finish(true)}>{done ? 'Reopen work' : 'Complete'}</button>
 </div>
</section>

<dialog class="modal" bind:this={dialog} aria-labelledby={anchor+'-title'} on:cancel={e=>{if(busy)e.preventDefault();}}>
 <div class="eyebrow">{enterName(entry)}</div>
 <h2 id={anchor+'-title'}>{prompt?.label}</h2>
 <form on:submit|preventDefault={() => save()}>
  <label>{prompt?.stem}…
   <textarea rows="4" bind:value bind:this={input} readonly={done} disabled={busy} required
    placeholder="Finish the sentence in your own words"></textarea>
  </label>
  <p class="fine">{done ? 'Reopen work to edit this subtask.' : 'Saved on this subtask for reference when writing the Work Set story.'}</p>
  {#if error}<p role="alert" class="alert">{error}</p>{/if}
  <div class="row wrap">
   {#if !done}
    <button type="submit" class="button primary" disabled={busy || (!value.trim())}>{busy?'Saving…':'Save reflection'}</button>
    {#if prompt && entry.metadata?.reflections?.[prompt.label]}
     <button type="button" class="text-button" disabled={busy} on:click={()=>save(true)}>Clear response</button>
    {/if}
   {/if}
   <button class="button" type="button" disabled={busy} on:click={()=>dialog.close()}>{done?'Close':'Cancel'}</button>
  </div>
 </form>
</dialog>

<style>
 .sub { padding:15px 20px 17px; border-top:1px solid #d9ded2; scroll-margin-top:6rem; }
 h1 { font:normal clamp(26px,4cqw,36px)/1.2 var(--serif); letter-spacing:0; margin:0; }
 h1 span { color:#57685c; font-size:12px; font-weight:500; margin-left:6px; }
 .controls,.prompts {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .controls {margin-top:11px}
 .prompts {gap:6px}
 .action {font-size:13px; padding:10px 20px; color:#2b513e;border:1px solid #2b513e}
 .controls button {display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 10px;font-size:12px;font-weight:500;line-height:1.35;border-radius:8px}
 .prompt {background:#f0f0ed;color:#505853;border:1px solid transparent}
 .prompt.filled {background:#2b513e;color:white}
 .controls button:hover:not(:disabled) {border-color:#2b513e}
 .research {margin:20px 0;padding-bottom:18px;border-bottom:1px solid #d9ded2}
 .research h2 {margin:0;font:normal 26px/1.2 Georgia,serif}
 .research textarea {display:block;width:100%;margin:10px 0 0;resize:vertical;line-height:1.6;font-size:16px}
 .save-row {margin-top:12px}
 .finish {display:flex;align-items:center;justify-content:flex-end;gap:12px;flex-wrap:wrap;margin-top:22px;padding-top:16px;border-top:1px solid #d9ded2}
 .note {margin:12px 0 0;border-left:3px solid #668463;padding:4px 12px;overflow-wrap:anywhere}
 .note :global(img) {max-width:100%;max-height:14rem;object-fit:contain}
 .note :global(p:last-child) {margin-bottom:0}
 dialog {max-height:90dvh;overflow:auto;overflow-wrap:anywhere}
 dialog h2 {margin:8px 0 16px}
 dialog .fine {margin:12px 0}

 @container todos (max-width:540px){.sub{padding:14px}.prompts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}.prompts button{justify-content:flex-start;padding:9px 6px}.finish button{flex:1}}
 @media(pointer:coarse){.controls button,.finish button{min-height:44px}}
</style>
