<script lang="ts">
 import {eventReport} from '$lib/storming-activities.mjs';
 let report: ReturnType<typeof eventReport> = [];
 let storyDialog: HTMLDialogElement;
 let preview: (typeof report)[number] | null = null;

 async function showStory(row: (typeof report)[number]) {
  preview = row;
  await tick();
  storyDialog.showModal();
 }
 import StoryPromptsEditor from './StoryPromptsEditor.svelte';
 import {onMount, tick} from 'svelte';
 import {api, message, notify, session} from '$lib/workspace';
 import {renderMarkdown} from '$lib/markdown.mjs';
 import type {Draft} from '$lib/types';
 import {CountyAddressSelection, resolveNearbyStoryCrossings, resolveStoryReviewLocation} from '$lib/story-review-location.mjs';
 import {validPoint} from '$lib/experiment-map.mjs';

 type PublicLocation = {label: string; latitude: number; longitude: number};
 let drafts: Draft[] = [];
 let selected: Draft | null = null;
 let reviewHeading: HTMLHeadingElement;
 let returnFocus: HTMLElement;
 let loading = false, resolving = false;
 let decision: 'approve' | 'reject' | null = null;
 let error = '', reviewError = '', label = '';
 let latitude: number | undefined, longitude: number | undefined;
 let candidates: PublicLocation[] = [];
 let addressMatches: PublicLocation[] = [];
 let selectedAddress: PublicLocation | null = null;
 let lookupAddress = '', lookupCity = '', lookupState = '', lookupStreet = '', lookupCrossStreet = '';
 let lookupError = '';
 $: reviewer = $session.profile?.roles.some(role => role === 'admin' || role === 'reviewer');
 $: request = selected?.meta?.private_story_location;
 $: approximate = request?.precision === 'area';
 $: areaLabel = approximate ? [request.city, request.state].filter(Boolean).join(', ') : '';
 $: valid = (approximate || label.trim()) && validPoint({latitude, longitude});
 $: busy = resolving || decision !== null;
 $: privateLabel = request ? [
  request.kind === 'intersection' ? request.street + ' & ' + request.crossStreet : request.address,
  request.city, request.state
 ].filter(Boolean).join(', ') : '';

 async function load() {
  loading = true;
  error = '';
  try {
   const result = await api.call<{drafts: Draft[]}>('content_list', {docType: 'experiment', mine: false});
   if (!result) throw new Error('Heron did not return the review queue.');
   report = eventReport(result.drafts);
   drafts = result.drafts.filter(draft => draft.status === 'submitted' && draft.meta?.journey_version);
  } catch (cause) {
   error = message(cause);
  } finally {
   loading = false;
  }
 }

 async function open(draft: Draft, trigger: HTMLElement) {
  returnFocus = trigger;
  selected = draft;
  candidates = [];
  addressMatches = [];
  selectedAddress = null;
  reviewError = '';
  lookupError = '';
  const saved = draft.meta?.private_story_location;
  lookupAddress = saved?.address ?? '';
  lookupCity = saved?.city ?? '';
  lookupState = saved?.state ?? '';
  lookupStreet = saved?.street ?? '';
  lookupCrossStreet = saved?.crossStreet ?? '';
  label = draft.meta?.location ?? '';
  latitude = draft.meta?.latitude;
  longitude = draft.meta?.longitude;
  await tick();
  reviewHeading.focus();
 }

 async function close() {
  selected = null;
  await tick();
  returnFocus?.focus();
 }

 function choose(candidate: PublicLocation) {
  ({label, latitude, longitude} = candidate);
  candidates = [];
 }

 function editLookup() {
  lookupError = '';
  candidates = [];
  addressMatches = [];
  selectedAddress = null;
  label = '';
  latitude = undefined;
  longitude = undefined;
 }

 async function resolve() {
  if (!request || busy) return;
  resolving = true;
  editLookup();
  try {
   candidates = await resolveStoryReviewLocation({
    ...request, address: lookupAddress, city: lookupCity, state: lookupState,
    street: lookupStreet, crossStreet: lookupCrossStreet
   });
   if (candidates.length === 1) choose(candidates[0]);
  } catch (cause) {
   lookupError = message(cause);
   if (cause instanceof CountyAddressSelection) addressMatches = cause.matches;
  } finally {
   resolving = false;
  }
 }

 async function selectAddress(addressPoint: PublicLocation) {
  if (busy) return;
  selectedAddress = addressPoint;
  addressMatches = [];
  lookupError = '';
  if (request?.precision !== 'nearby') {
   choose(addressPoint);
   return;
  }
  resolving = true;
  candidates = [];
  label = '';
  latitude = undefined;
  longitude = undefined;
  try {
   candidates = await resolveNearbyStoryCrossings(addressPoint);
   if (candidates.length === 1) choose(candidates[0]);
  } catch (cause) {
   lookupError = message(cause);
  } finally {
   resolving = false;
  }
 }

 async function review(action: 'approve' | 'reject') {
  if (!selected || busy || (action === 'approve' && request && !valid)) return;
  if (action === 'reject' && !window.confirm('Reject “' + selected.title + '”? The author will keep their copy. This submission will leave the review queue.')) return;
  decision = action;
  reviewError = '';
  try {
   if (action === 'reject') {
    await api.call('content_reject', {id: selected.id}, {});
   } else await api.call('content_approve', {id: selected.id}, request ? {
    story_location: {label: approximate ? areaLabel : label.trim(), latitude, longitude}
   } : {});
   drafts = drafts.filter(draft => draft.id !== selected?.id);
   await close();
   notify(action === 'reject' ? 'Story rejected.' : 'Story approved.');
   await load();
  } catch (cause) {
   reviewError = message(cause);
  } finally {
   decision = null;
  }
 }

 onMount(() => { if (reviewer) void load(); });
</script>

<svelte:head><title>Manage Content · Regenerate Skagit</title></svelte:head>

<div class="page-heading">
 <a class="text-link" href="/admin/">Administration</a>
 <h1>Manage Content</h1>
</div>

{#if !reviewer}
 <p class="panel">This page requires administrator or reviewer access for this site.</p>
{:else}
 <StoryPromptsEditor />
 <details class="panel report">
  <summary>Event story report ({report.length})</summary>
  <p>Usernames identify submitters even when their public byline is anonymous. Keep this report private.</p>
  <table>
   <thead><tr><th>Event</th><th>Work Set</th><th>Submitter</th><th>Story</th><th>Status</th><th>Submitted</th><th>Source</th></tr></thead>
   <tbody>
    {#each report as row}
     <tr><td>{row.event}</td><td>{row.work}</td><td><strong>{row.username}</strong><br/><small>Author · {row.author}</small></td>
      <td><button class="text-link story-link" type="button" aria-haspopup="dialog" on:click={() => showStory(row)}>{row.title}</button></td><td>{row.status}</td>
      <td>{row.date}</td><td>{row.source}{row.duplicate ? ' · Duplicate' : ''}</td></tr>
    {:else}
     <tr><td colspan="7">No event submissions found.</td></tr>
    {/each}
   </tbody>
  </table>
 </details>
 <dialog class="story report-preview" bind:this={storyDialog} aria-labelledby="preview-title" on:close={() => preview = null}>
  {#if preview}
   <div class="row between">
    <h2 id="preview-title">{preview.title}</h2>
    <form method="dialog"><button class="button" type="submit">Close</button></form>
   </div>
   <p>{preview.author} · {preview.status}</p>
   <div class="invitation-body">{@html renderMarkdown(preview.markdown)}</div>
  {/if}
 </dialog>
 {#if error}<p role="alert" class="alert">{error}</p>{/if}
 <div class="review-layout">
  <section class="panel queue" aria-labelledby="queue-heading">
   <div class="row wrap between">
    <h2 id="queue-heading">Submitted stories</h2>
    <button class="button" disabled={loading || busy} on:click={load}>Refresh</button>
   </div>
   {#if loading}<p role="status">Loading stories…</p>{/if}
   {#each drafts as draft (draft.id)}
    <button type="button" class="queue-story" class:active={selected?.id === draft.id}
     aria-pressed={selected?.id === draft.id} disabled={busy} on:click={event => open(draft, event.currentTarget)}>
     <strong>{draft.title}</strong>
     <span>{[draft.author, typeof draft.submitted_at === 'string' ? draft.submitted_at.slice(0, 10) : ''].filter(Boolean).join(' · ')}</span>
    </button>
   {:else}
    {#if !loading && !error}<p>No stories are awaiting review on this site.</p>{/if}
   {/each}
  </section>

  {#if selected}
   <section class="panel story" aria-labelledby="review-title">
    <div class="row wrap between">
     <h2 id="review-title" tabindex="-1" bind:this={reviewHeading}>{selected.title}</h2>
     <button class="button" disabled={busy} on:click={close}>Close review</button>
    </div>
    <div class="invitation-body">{@html renderMarkdown(selected.meta?.story_markdown || selected.body_md)}</div>
    {#if !request && validPoint(selected.meta)}
     <p>Public location · {selected.meta.location} ({selected.meta.latitude}, {selected.meta.longitude})</p>
     <a class="text-link" href={'https://www.openstreetmap.org/?mlat='+selected.meta.latitude+'&mlon='+selected.meta.longitude} target="_blank" rel="noopener noreferrer">Check the marker on OpenStreetMap</a>
    {/if}
    <form on:submit|preventDefault={() => review('approve')}>
     {#if request}
      <section class="request" aria-label="Private location request">
       <h3>Private location request</h3>
       <p>{privateLabel}</p>
       <p>Requested precision · {approximate ? 'Approximate area' : request.precision === 'nearby' ? 'Nearby intersection' : 'Exact location'}</p>
       <fieldset disabled={busy}>
        <legend>County lookup details</legend>
        <p class="fine">Corrections here apply to the lookup. The author’s original request stays on the story.</p>
        {#if request.kind === 'intersection'}
         <div class="date-grid">
          <label>Street<input bind:value={lookupStreet} on:input={editLookup} /></label>
          <label>Cross street<input bind:value={lookupCrossStreet} on:input={editLookup} /></label>
         </div>
        {:else}
         <label>Street address<input bind:value={lookupAddress} on:input={editLookup} /></label>
         <div class="date-grid">
          <label>City or postal community<input bind:value={lookupCity} on:input={editLookup} /></label>
          <label>State<input bind:value={lookupState} on:input={editLookup} /></label>
         </div>
        {/if}
       </fieldset>
       {#if lookupError}<p class="alert" role="alert">{lookupError}</p>{/if}
       <button type="button" class="button" disabled={busy} on:click={resolve}>
        {resolving ? 'Looking up location…' : 'Find location with Skagit County'}
       </button>
       {#if selectedAddress}
        <p role="status"><strong>Selected private address</strong> {selectedAddress.label} · {selectedAddress.latitude}, {selectedAddress.longitude}</p>
       {/if}
       {#if addressMatches.length}
        <section class="matches" aria-label="Private county address matches">
         <h4>County address matches</h4>
         <p class="fine">Verify the county address before selecting it. {request.precision === 'nearby' ? 'The console uses it to find a nearby crossing.' : ''}</p>
         <div class="row wrap">
          {#each addressMatches as match}
           <button type="button" class="button" disabled={busy} on:click={() => selectAddress(match)}>
            {match.label} · {match.latitude}, {match.longitude}
           </button>
          {/each}
         </div>
        </section>
       {/if}
       {#if candidates.length > 1}
        <div class="row wrap matches" aria-label="Matching public locations" role="group">
         {#each candidates as candidate}
          <button type="button" class="button" disabled={busy} on:click={() => choose(candidate)}>
           {candidate.label} · {candidate.latitude}, {candidate.longitude}
          </button>
         {/each}
        </div>
       {/if}
      </section>
      <fieldset disabled={busy}>
       <legend>Public map marker</legend>
       {#if request.precision === 'nearby'}<p class="fine">Use the public intersection name and the coordinates of that crossing.</p>{/if}
        {#if approximate}
        <p><strong>Public label</strong> {areaLabel}</p>
        <p class="fine">Heron rounds both coordinates to two decimals before saving. The public map shades the resulting area.</p>
       {:else}
        <label>Public label<input bind:value={label} required maxlength="240" /></label>
       {/if}
       <div class="date-grid">
        <label>Latitude<input type="number" min="-90" max="90" step="any" bind:value={latitude} required /></label>
        <label>Longitude<input type="number" min="-180" max="180" step="any" bind:value={longitude} required /></label>
       </div>
       {#if valid && !approximate}
        <a class="text-link map-link" href={'https://www.openstreetmap.org/?mlat=' + latitude + '&mlon=' + longitude + '#map=17/' + latitude + '/' + longitude}
         target="_blank" rel="noopener noreferrer">Preview marker on OpenStreetMap</a>
       {/if}
      </fieldset>
     {/if}
     {#if reviewError}<p class="alert" role="alert">{reviewError}</p>{/if}
     <div class="row wrap review-actions">
      <button type="submit" class="button primary" disabled={busy || (!!request && !valid)}>
       {decision === 'approve' ? 'Approving…' : request ? 'Approve story and location' : 'Approve story'}
      </button>
      <button type="button" class="button reject" disabled={busy} on:click={() => review('reject')}>
       {decision === 'reject' ? 'Rejecting…' : 'Reject story'}
      </button>
     </div>
    </form>
   </section>
  {/if}
 </div>
{/if}

<style>
 .report{overflow-x:auto;margin-block:1rem}
 .report summary{cursor:pointer;font-weight:700}
 .report :is(td,th){padding:.6rem;text-align:left;vertical-align:top;border-bottom:1px solid #ccc}
 .report :is(td,small){overflow-wrap:anywhere}
 .story-link{background:none;border:0;padding:0;font:inherit;text-align:left;text-decoration:underline;cursor:pointer}
 .report-preview{width:min(42rem,92vw);max-height:85dvh;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:1.5rem;color:inherit}
 .report-preview::backdrop{background:rgb(0 0 0 / .45)}
 .report-preview h2{min-width:0;margin:0}
 .review-layout { display: grid; grid-template-columns: minmax(14rem, 1fr) minmax(0, 2fr); gap: 1rem; align-items: start; }
 .queue h2, .story h2 { margin-bottom: 0; overflow-wrap: anywhere; }
 .queue-story { display: grid; gap: .25rem; width: 100%; text-align: left; padding: .75rem; margin-top: .5rem; border: 1px solid var(--line); border-radius: 7px; background: transparent; color: inherit; overflow-wrap: anywhere; }
 .queue-story span { font-size: .85rem; color: var(--muted); }
 .queue-story:hover, .queue-story.active { background: #edf0e4; }
 .story .invitation-body { margin-top: 1rem; overflow-wrap: anywhere; }
 .story .invitation-body :global(img) { max-width: 100%; height: auto; }
 .request { background: #f0f3e8; padding: 1rem; border-radius: 7px; margin: 1rem 0; overflow-wrap: anywhere; }
 .reject { color: #902921; border-color: currentColor; background: white; }
 .matches, .map-link, .review-actions { margin-top: .9rem; }
 .matches .button { white-space: normal; text-align: left; }
 legend { font-weight: 650; }
 @media (max-width: 760px) { .review-layout { grid-template-columns: minmax(0, 1fr); } }
</style>
