<script lang="ts">
 import {onDestroy} from 'svelte';
 import {api, ApiError} from './workspace';
 import {capturePage, problemReport, reportPage, screenshotData} from './problem-report.mjs';

 let sending = false, consent = false;
 let created: {number:number; url:string} | null = null;
 let dialog: HTMLDialogElement;
 let page = '', summary = '', steps = '', expected = '', status = '';
 let image: Blob | undefined, preview = '';
 let canShare = false, canCapture = false, capturing = false, disposed = false;
 $: report = problemReport(page || 'https://my.regenerateskagit.org/', summary, steps, expected);

 function open() {
  page = reportPage(location.href);
  canShare = typeof navigator.share === 'function';
  canCapture = !!navigator.mediaDevices?.getDisplayMedia;
  dialog.showModal();
 }
 function setImage(blob?: Blob) {
  if (preview) URL.revokeObjectURL(preview);
  consent = false;
  image = blob;
  preview = blob ? URL.createObjectURL(blob) : '';
  status = '';
 }
 function clear() {
  setImage();
  created = null;
  summary = steps = expected = '';
 }
 onDestroy(() => { disposed = true; setImage(); });

 async function submit() {
  if (sending || created || !consent || !summary.trim()) return;
  sending = true;
  status = '';
  try {
   let screenshot;
   if (image) {
    try { screenshot = await screenshotData(image); }
    catch { status = 'Choose a smaller screenshot or remove it, then try again.'; return; }
   }
   created = await api.call<{number:number; url:string}>('member_problem_report', {}, {
    ...report.payload, screenshot, public_consent:consent
   });
   if (!created?.number) throw new Error('Missing issue number');
  } catch (error) {
   const code = error instanceof ApiError ? error.status : 0;
   status = code === 401 || code === 403 ? 'Please sign in again or use email.'
    : code === 429 ? 'Please wait a minute between reports.'
    : code === 503 ? 'Direct reporting is unavailable. Please use Draft email below.'
    : code === 400 || code === 413 ? 'Check the report and screenshot, then try again.'
    : 'Could not confirm submission. Check the issue list before retrying or use email.';
  } finally { sending = false; }
 }

 async function capture() {
  capturing = true;
  dialog.close();
  try {
   const blob = await capturePage(navigator.mediaDevices, document.createElement('video'), document.createElement('canvas'));
   if (!disposed) setImage(blob);
  } catch {
   status = 'No screenshot taken. Try again or choose an image from your device.';
  } finally {
   capturing = false;
   if (!disposed) dialog.showModal();
  }
 }
 async function share() {
  const data: ShareData = {title:summary.trim(), text:report.body};
  if (image) {
   const file = image instanceof File ? image : new File([image], 'screenshot.png', {type:'image/png'});
   if (!navigator.canShare?.({files:[file]})) {
    status = 'This device can’t share the image with the report. Download it or remove it to share just the text.';
    return;
   }
   data.files = [file];
  }
  try {
   await navigator.share(data);
  } catch (error) {
   if (!(error instanceof DOMException && error.name === 'AbortError')) status = 'Sharing failed. Copy the report or draft an email instead.';
  }
 }
 async function copy(screenshot = false) {
  try {
   if (screenshot && image) {
    await navigator.clipboard.write([new ClipboardItem({[image.type]: image})]);
    status = 'Screenshot copied. Paste it into your email.';
   } else {
    await navigator.clipboard.writeText(report.body);
    status = 'Report copied.';
   }
  } catch {
   status = screenshot ? 'Download the image and attach it manually.' : 'Select the report text below and copy it manually.';
  }
 }
</script>

<button type="button" class="text-button report-trigger" disabled={capturing} aria-haspopup="dialog" on:click={open}>Report a problem</button>
<dialog class="modal" bind:this={dialog} aria-labelledby="report-title" on:cancel={event => { if (sending) event.preventDefault(); }} on:close={() => {if (!capturing && !dialog.open) clear();}}>
 <div class="row between">
  <h2 id="report-title">Report a problem</h2>
  <button type="button" class="text-button" disabled={sending} on:click={() => dialog.close()}>Close</button>
 </div>
 {#if created}
  <p role="status">Thank you. Your report is now <a class="text-link" href={created.url} target="_blank" rel="noopener noreferrer">GitHub issue #{created.number}</a>.</p>
 {:else}
 <fieldset disabled={sending}>
 <p class="fine">Page · {page}</p>
 <label>What went wrong?<input bind:value={summary} on:input={() => consent = false} maxlength="120" placeholder="For example, my photo didn’t save" required/></label>
 <label>What did you do before it happened?<textarea rows="3" bind:value={steps} on:input={() => consent = false} maxlength="600"></textarea></label>
 <label>What did you expect?<textarea rows="2" bind:value={expected} on:input={() => consent = false} maxlength="300"></textarea></label>
 <h3>Screenshot (optional)</h3>
 {#if canCapture}
  <p class="fine">Choose this tab when prompted. Sharing stops after one frame.</p>
  <button type="button" class="button small" on:click={capture}>Take screenshot</button>
 {/if}
 <label>Choose a screenshot<input type="file" accept="image/png,image/jpeg,image/webp" on:change={event => {
  const file = event.currentTarget.files?.[0];
  if (file) setImage(file);
  event.currentTarget.value = '';
 }}/></label>
 {#if image}
  <img src={preview} alt="Screenshot to review before sharing"/>
  <div class="row wrap">
   <button type="button" class="text-button" on:click={() => copy(true)}>Copy screenshot</button>
   <a class="text-link" href={preview} download={image instanceof File ? image.name : 'screenshot.png'}>Download</a>
   <button type="button" class="text-button" on:click={() => setImage()}>Remove</button>
  </div>
  <p class="fine">The screenshot will be included in your public issue. For email, attach it manually.</p>
 {/if}

 <p>GitHub issues are public. Check the text and screenshot for private information before sharing.</p>
 {#if summary.trim()}
  <label>Report preview<textarea readonly rows="5" value={report.body}></textarea></label>
  <div class="row wrap">
   <label class="consent"><input type="checkbox" bind:checked={consent}/> I’m ready to publish this report{image ? ' and screenshot' : ''} publicly on GitHub.</label>
   <button type="button" class="button primary" disabled={sending || !consent} on:click={submit}>{sending ? 'Submitting…' : 'Submit issue'}</button>
   {#if canShare}<button type="button" class="button" on:click={share}>Share report</button>{/if}
   <a class="button" href={report.email}>Draft email</a>
   <button type="button" class="text-button" on:click={() => copy()}>Copy report</button>
  </div>
 {:else}
  <p class="fine">Describe what went wrong to prepare a GitHub issue or email.</p>
 {/if}
 {#if status}<p role="status">{status}</p>{/if}
 </fieldset>
 {/if}
</dialog>

<style>
 fieldset { margin:0; padding:0; border:0; min-width:0; }
 label.consent { display:flex; align-items:flex-start; gap:.6rem; }
 .consent input { width:auto; flex:none; }
 .report-trigger { font-size:.875rem; color:var(--ink); }
 dialog { max-height: 90dvh; overflow-y: auto; overflow-wrap: anywhere; text-align:left; font-size:1rem; }
 label { display:grid; gap:.35rem; margin:.85rem 0; }
 img { display:block; width:100%; max-height:16rem; object-fit:contain; margin:.75rem 0; }
 input, textarea { min-width:0; width:100%; }
</style>
