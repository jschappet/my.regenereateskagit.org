<script lang="ts">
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
 export let persist: (edit:TaskEdit) => Promise<void>;
 export let busy: boolean;

 let dialog: HTMLDialogElement;
 let input: HTMLTextAreaElement;
 let prompt: Prompt | null = null;
 let value = '', error = '', actionError = '';
 let preview = false;
 $: done = entry.status === 'Completed';
 $: research = entry.md_body ?? entry.body_md ?? '';

 async function open(selected: Prompt | null) {
  prompt = selected;
  value = selected ? entry.metadata?.reflections?.[selected.label] ?? '' : research;
  error = '';
  preview = done && !selected;
  await tick();
  dialog.showModal();
  input?.focus();
 }

 async function save(clear = false) {
  if (busy || done || (prompt && !clear && !value.trim())) return;
  error = '';
  try {
   await persist(prompt ? {kind:'reflection',key:prompt.label,value:clear ? '' : value} : {kind:'notes',value});
   dialog.close();
  } catch (cause) { error = message(cause); }
 }

 async function toggle() {
  actionError = '';
  try { await persist({kind:'status',done:!done,date:washingtonDate()}); }
  catch (cause) { actionError = message(cause); }
 }
</script>

<section class="sub" id={anchor} aria-labelledby={anchor+'-name'}>
 <div class="row between wrap">
  <h3 id={anchor+'-name'}>{enterName(entry)}
   {#if done}<span>✓ Completed</span>{:else if entry.status==='Pending'}<span>Postponed</span>{/if}
  </h3>
  <button class="text-button action" type="button" disabled={busy} on:click={toggle}>{done ? 'Reopen work' : 'Complete'}</button>
 </div>
 {#if actionError}<p class="alert" role="alert">{actionError}</p>{/if}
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
  <button type="button" class="research" disabled={busy} aria-haspopup="dialog" on:click={() => open(null)}>
   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 3h15v18H5zM2 7h6M2 12h6M2 17h6M11 8h6m-6 4h6"/></svg>
   Research Notes
  </button>
 </div>
 {#if research.trim()}<div class="invitation-body note">{@html renderMarkdown(research)}</div>{/if}
 <SubtaskPhotos {entry} readonly={done} persist={photo => persist({kind:'photo',photo})}/>
</section>

<dialog class="modal" bind:this={dialog} aria-labelledby={anchor+'-title'} on:cancel={e=>{if(busy)e.preventDefault();}}>
 <div class="eyebrow">{enterName(entry)}</div>
 <h2 id={anchor+'-title'}>{prompt?.label ?? 'Research Notes'}</h2>
 <form on:submit|preventDefault={() => save()}>
  {#if !prompt && !done}
   <div class="row wrap">
    <button class="button small" class:primary={!preview} type="button" aria-pressed={!preview} on:click={()=>preview=false}>Edit</button>
    <button class="button small" class:primary={preview} type="button" aria-pressed={preview} on:click={()=>preview=true}>Preview</button>
   </div>
  {/if}
  {#if preview}
   {#if value.trim()}<div class="invitation-body note">{@html renderMarkdown(value)}</div>{:else}<p>No research notes yet.</p>{/if}
  {:else}
   <label>{prompt ? prompt.stem+'…' : 'Subtask notes · Markdown'}
    <textarea rows={prompt?4:9} bind:value bind:this={input} readonly={done} disabled={busy} required={!!prompt}
     placeholder={prompt?'Finish the sentence in your own words':'Record observations, questions and links…'}></textarea>
   </label>
  {/if}
  <p class="fine">{done ? 'Reopen work to edit this subtask.' : 'Saved on this subtask for reference when writing the Work Set story.'}</p>
  {#if error}<p role="alert" class="alert">{error}</p>{/if}
  <div class="row wrap">
   {#if !done}
    <button type="submit" class="button primary" disabled={busy || (!!prompt && !value.trim())}>{busy?'Saving…':prompt?'Save reflection':'Save notes'}</button>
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
 h3 { font:600 15px/1.45 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; letter-spacing:0; margin:0; }
 h3 span { color:#57685c; font-size:12px; font-weight:500; margin-left:6px; }
 .controls,.prompts {display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .controls {margin-top:11px}
 .prompts {gap:6px}
 .action {font-size:13px; padding:7px; color:#2b513e}
 .controls button {display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 10px;font-size:12px;font-weight:500;line-height:1.35;border-radius:8px}
 .prompt {background:#f0f0ed;color:#505853;border:1px solid transparent}
 .prompt.filled {background:#2b513e;color:white}
 .controls button:hover:not(:disabled) {border-color:#2b513e}
 .research {margin-left:auto;background:#fffefa;color:#2b513e;border:1px solid #2b513e}
 .note {margin:12px 0 0;border-left:3px solid #668463;padding:4px 12px;overflow-wrap:anywhere}
 .note :global(img) {max-width:100%;max-height:14rem;object-fit:contain}
 .note :global(p:last-child) {margin-bottom:0}
 dialog {max-height:90dvh;overflow:auto;overflow-wrap:anywhere}
 dialog h2 {margin:8px 0 16px}
 dialog .fine {margin:12px 0}
 @container todos (max-width:690px){.research{margin-left:0}}
 @container todos (max-width:540px){.sub{padding:14px}.prompts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}.prompts button{justify-content:flex-start;padding:9px 6px}.research{width:100%}}
 @media(pointer:coarse){.controls button,.action{min-height:44px}}
</style>
