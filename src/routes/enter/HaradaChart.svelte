<script lang="ts">
 import {tick} from 'svelte';
 import type {Entry} from './sample-tree';
 import {chartLimit, haradaChildren, haradaName, haradaProgress, haradaSlots} from './harada';

 export let entries: Entry[];
 export let rootId: number;
 export let openEntry: ((id: number) => void) | undefined = undefined;
 export let selectEntry: ((id: number) => void) | undefined = undefined;
 export let addChild: ((id: number) => void) | undefined = undefined;
 export let openLabel = 'Open details';
 export let includedIds: ReadonlySet<number> | undefined = undefined;
 export let checkedIds: ReadonlySet<number> | undefined = undefined;
 export let toggleEntry: ((id:number, checked:boolean) => void) | undefined = undefined;
 let focusId: number | null = null;
 let selectedId: number | null = null;
 let mode: 'auto' | 'overview' | 'full' = 'auto';
 let detail: HTMLElement;
 let heading: HTMLElement;

 $: root = entries.find(entry => entry.id === rootId);
 $: focused = entries.find(entry => entry.id === focusId) ?? root;
 $: selected = entries.find(entry => entry.id === selectedId);
 $: areas = root ? haradaChildren(entries, root.id) : [];
 $: currentChildren = focused ? haradaChildren(entries, focused.id) : [];
 $: progress = root ? haradaProgress(entries, focused?.id ?? root.id,includedIds) : {completed:0, total:0};

 function navigate(id: number | null) {
  focusId = id;
  selectedId = null;
  if (root) selectEntry?.(id ?? root.id);
  void tick().then(() => heading?.focus());
 }
 function choose(entry: Entry) {
  selectedId = entry.id;
  selectEntry?.(entry.id);
  void tick().then(() => detail?.focus());
 }
 function isIncluded(entry: Entry) {return !includedIds || includedIds.has(entry.id);}
 function isTerminal(entry: Entry) {return entry.status === 'Closed' || entry.status === 'Completed';}
</script>

{#snippet cell(entry: Entry, kind: 'goal'|'area'|'action')}
 <button type="button" class="cell" class:goal={kind==='goal'} class:area={kind==='area'} class:complete={entry.status==='Completed'} class:unselected={includedIds && !includedIds.has(entry.id)}
  aria-label={`${kind}: ${haradaName(entry)}. ${entry.status}${includedIds && !includedIds.has(entry.id) ? ', supporting area, not committed' : ''}${checkedIds ? (checkedIds.has(entry.id) ? ', selected' : ', not selected') : ''}`}
  title={haradaName(entry)} on:click={() => kind==='area' ? navigate(entry.id) : choose(entry)}>
  <strong>{haradaName(entry)}</strong>
  <small>{entry.status==='Completed' ? '✓ Completed' : entry.status}{#if checkedIds} · {checkedIds.has(entry.id)?'Selected':'Not selected'}{/if}{#if includedIds && !includedIds.has(entry.id)} · Context{/if}</small>
 </button>
{/snippet}

{#snippet empty(parentId:number, label:string, index:number)}
 {#if addChild}
  <button class="cell empty" type="button" aria-label={`${label} ${index<4?index+1:index} under ${haradaName(entries.find(e=>e.id===parentId)!)}`} on:click={() => addChild?.(parentId)}>+ {label}</button>
 {:else}
  <span class="cell empty" aria-hidden="true">·</span>
 {/if}
{/snippet}

{#snippet block(parent: Entry, main:boolean)}
 {@const kids = haradaChildren(entries,parent.id)}
 <div class="block" class:main-block={main} role="group" aria-label={haradaName(parent)}>
  {#each haradaSlots(kids) as item, index}
   {#if index===4}
    {@render cell(parent,main?'goal':'area')}
   {:else if item}
    {@render cell(item,main?'area':'action')}
   {:else}
    {@render empty(parent.id,main?'Add area':'Add action',index)}
   {/if}
  {/each}
  {#if kids.length>chartLimit}
   <button type="button" class="more" on:click={() => navigate(parent.id)}>+ {kids.length-chartLimit} more</button>
  {/if}
 </div>
{/snippet}

{#if root && focused}
 <section class="harada-chart panel" aria-label="Harada chart">
  <div class="chart-header">
   <div>
    <h2 tabindex="-1" bind:this={heading}>{haradaName(focused)}</h2>
    <p class="fine">{progress.completed} of {progress.total} steps completed · {focusId ? 'Explore small actions' : 'Break your idea into supporting areas'}</p>
   </div>
   {#if focusId!==null}
    <button class="button compact" type="button" on:click={() => navigate(focused.parentId === rootId || focused.id === rootId ? null : focused.parentId)}>← Back</button>
    <button class="button compact" type="button" on:click={() => navigate(null)}>Goal overview</button>
   {:else}
    <div class="row wrap" role="group" aria-label="Chart layout">
     <button type="button" class="button compact" aria-pressed={mode==='auto'} class:primary={mode==='auto'} on:click={() => mode='auto'}>Auto</button>
     <button type="button" class="button compact" aria-pressed={mode==='overview'} class:primary={mode==='overview'} on:click={() => mode='overview'}>Overview</button>
     <button type="button" class="button compact" aria-pressed={mode==='full'} class:primary={mode==='full'} on:click={() => mode='full'}>Full chart</button>
    </div>
   {/if}
  </div>
  {#if focusId===null}
   <div class="overview" class:auto={mode==='auto'} hidden={mode==='full'}>
    {@render block(root,true)}
   </div>
   <div class="full-wrap" class:auto={mode==='auto'} hidden={mode==='overview'}>
    <div class="full-grid">
     {#each haradaSlots(areas) as area,index}
      {#if index===4}
       {@render block(root,true)}
      {:else if area}
       {@render block(area,false)}
      {:else}
       <div class="block vacant" aria-hidden="true"></div>
      {/if}
     {/each}
    </div>
   </div>
  {:else}
   <div class="overview">
    <div class="block main-block" role="group" aria-label={haradaName(focused)}>
     {#each haradaSlots(currentChildren) as item,index}
      {#if index===4}
       {@render cell(focused,'goal')}
      {:else if item}
       {@render cell(item,'action')}
      {:else}
       {@render empty(focused.id,focused.id===rootId?'Add area':'Add action',index)}
      {/if}
     {/each}
    </div>
   </div>
  {/if}
  {#if currentChildren.length > chartLimit}
   <section class="overflow" aria-label="Additional steps">
    <h3>Additional steps ({currentChildren.length-chartLimit})</h3>
    <ul>
     {#each currentChildren.slice(chartLimit) as item (item.id)}
      <li><button class="button compact" type="button" on:click={() => choose(item)}>{haradaName(item)} · {item.status}</button></li>
     {/each}
    </ul>
   </section>
  {/if}
  {#if selected}
   <section class="selection" aria-label="Selected Enter" tabindex="-1" bind:this={detail}>
    <div class="row wrap between"><h3>{haradaName(selected)}</h3><span>{selected.status}</span></div>
    {#if selected.notes}<p class="notes">{selected.notes}</p>{/if}
    <div class="row wrap">
     {#if openEntry && isIncluded(selected)}<button class="button primary" type="button" on:click={() => openEntry?.(selected!.id)}>{openLabel}</button>{/if}
     {#if toggleEntry && checkedIds && !isTerminal(selected)}
      <button class="button primary" type="button" on:click={() => toggleEntry?.(selected!.id,!checkedIds?.has(selected!.id))}>{checkedIds.has(selected.id)?'Remove from Work Set':'Include in Work Set'}</button>
     {/if}
     {#if haradaChildren(entries,selected.id).length || addChild}
      <button class="button" type="button" on:click={() => navigate(selected!.id)}>Explore steps</button>
     {/if}
     {#if addChild}<button class="button" type="button" on:click={() => addChild?.(selected!.id)}>+ Add child step</button>{/if}
     <button class="button" type="button" on:click={() => {selectedId=null; heading?.focus();}}>Close details</button>
    </div>
   </section>
  {/if}
  {#if addChild && currentChildren.length>=chartLimit}<button class="button" type="button" on:click={() => addChild?.(focused!.id)}>+ Add another step</button>{/if}
  <p class="fine chart-help">Empty cells are optional. Existing lists and trees keep every step accessible.</p>
 </section>
{/if}

<style>
 .harada-chart { container-type: inline-size; min-width:0; margin-block:1rem; }
 .chart-header {display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-start; gap:.65rem; margin-bottom:.8rem}
 h2,h3,p {margin:0}
 .chart-header p,.chart-help {margin-top:.35rem}
 .overview {max-width:42rem; margin-inline:auto}
 .block {display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.22rem; border:1px solid var(--line); border-radius:.45rem; padding:.25rem; min-width:0; background:var(--phase-surface,#eef1e7);}
 .main-block {border:2px solid var(--green,#6a804f)}
 .cell {font:inherit; text-align:center; overflow-wrap:anywhere; min-width:0; min-height:3.8rem; display:flex; flex-direction:column; gap:.25rem; align-items:center; justify-content:center; border:1px solid var(--line); border-radius:.25rem; padding:.4rem; background:#fffefa; color:#26382a}
 button.cell {cursor:pointer}
 .cell strong {font-weight:650}
 .cell small {font-size:.8rem;color:inherit;line-height:1.25}
 .cell.area {background:#e9eddf}
 .cell.goal {background:#34583a;color:white}
 .cell.goal small {color:white;}
 .cell.complete:not(.goal) {background:#dcebdc;color:#234b31}
 .cell.empty {border-style:dashed;color:#586452;background:transparent;font-size:.85rem}
 .cell.unselected {border-style:dashed}
 button:focus-visible {outline:3px solid #0d83ae; outline-offset:2px}
 .full-wrap {overflow-x:auto}
 .full-grid {display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.35rem; min-width:63rem}
 .full-grid .cell {font-size:.85rem; min-height:4.5rem}
 .full-grid .cell small {font-size:.78rem}
 .full-grid .vacant {min-height:13rem; background:transparent; border-style:dashed}
 .full-wrap.auto {display:none}
 @container (min-width: 63rem) {
  .full-wrap.auto:not([hidden]) {display:block}
  .overview.auto:not([hidden]) {display:none}
 }
 [hidden] {display:none!important}
 .more {grid-column:1/-1; font:inherit; min-height:2rem; border:1px solid var(--line); background:#fffefa; border-radius:.25rem; cursor:pointer}
 .selection,.overflow {margin-block:.8rem; padding:.7rem; border:1px solid var(--line); border-radius:.4rem}
 .selection .notes {white-space:pre-wrap; overflow-wrap:anywhere; margin-block:.65rem}
 .selection .row {margin-top:.4rem}
 .overflow ul {padding-left:1rem}
 .overflow li {margin-top:.35rem}
 @container (max-width: 26rem) {
  .block {gap:.15rem; padding:.15rem}
  .cell {padding:.25rem; font-size:.85rem; min-height:4rem}
 }
</style>
