<script lang="ts">
 import { message } from '$lib/workspace';
 import { page } from '$app/stores';
 import type { Draft } from '$lib/types';
 import { locationLabel } from '$lib/enter-location.mjs';
 import { washingtonDate } from '$lib/timesheet.mjs';
 import { getVisibleEntries, readWorkspaceTree, saveWorkspace, workspaceType, workSetName } from '../enter/workspaces';
 import { formatEffort } from '../enter/task/effort';
 import { dateLabel, enterName, taskUrl, storyUrl } from '../enter/task/tasks';
 import CommitmentTask from './CommitmentTask.svelte';
 import { completeWorkSet, visibleProjects, committedTasks, filteredWork, defaultFilters, updateTask, type TaskEdit } from './commitments';

 export let documents: Draft[];
 export let loading: boolean;
 export let userId: number | undefined;

 let filters = defaultFilters();
 let dates: HTMLDialogElement;
 let range = defaultFilters();
 let busy = false;
 const distinct = (values:string[]) => [...new Set(values.filter(Boolean))].sort();

 function projects(draft:Draft) {
  const tree = readWorkspaceTree(draft);
  const visible = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
  return committedTasks(visible,tree.commits ?? []).map(group => {
   const {commit,root,tasks} = group;
   const entries = [root,...tasks.map(t => t.entry)];
   const tags = distinct([...(draft.tag_names ?? []),...entries.flatMap(e => e.tags ?? [])]);
   const locations = distinct(entries.map(e => locationLabel(e.location || '')));
   const title = workSetName(commit,root.interest);
   const keywords = [title,draft.title,commit.storyTitle,...locations,...tags,
    ...entries.flatMap(e => [e.interest,e.notes,e.md_body ?? e.body_md,...Object.values(e.metadata?.reflections ?? {})])].join(' ');
   return {...group,tree,visible,draft,title,keywords,tags,locations,
    id:'work-'+draft.revision.document_id+'-'+commit.id, due:commit.timing?.endDate ?? '',
    created:washingtonDate(new Date(commit.createdAt || commit.savedAt))};
  });
 }
 type Project = ReturnType<typeof projects>[number];

 function collectWork(drafts:Draft[], ownerId:number|undefined) {
  const workSets:Project[] = [];
  let unavailable = 0;
  for (const draft of drafts) {
   if (ownerId === undefined || draft.submitted_by !== ownerId || draft.doc_type !== workspaceType) continue;
   try { workSets.push(...projects(draft)); }
   catch { unavailable += 1; }
  }
  return {workSets:filteredWork(workSets,defaultFilters()),unavailable};
 }
 $: ({workSets,unavailable} = collectWork(documents,userId));
 $: allTasks = workSets.flatMap(w => w.tasks);
 $: completedCount = allTasks.filter(t => t.entry.status === 'Completed').length;
 $: allComplete = !loading && !unavailable && workSets.length > 0 && workSets.every(w => w.finished);
 let showCompleted = false;
 let expanded = new Set<string>();
 $: visibleSets = visibleProjects(workSets,showCompleted);
 $: shown = filteredWork(visibleSets,filters);

 let filtersOpen = false;

 function toggleCompleted() {
  showCompleted = !showCompleted;
  if (showCompleted) {
   const withCompleted = workSets.filter(w => w.tasks.some(t => t.entry.status === 'Completed'));
   expanded = new Set([...expanded,...withCompleted.map(w => w.id)]);
  }
 }

 function workHref(id:string) {
  return '/todos/?work='+encodeURIComponent(id);
 }

 $: selectedId = $page.url.searchParams.get('work');
 $: taskId = $page.url.searchParams.get('task');
 $: viewTasks = $page.url.searchParams.get('tasks') !== '0';
 $: selected = workSets.find(work => work.id === selectedId);
 $: focusedTask = selected?.starting && String(selected.starting.id) === taskId
  ? selected.starting : selected?.tasks.find(t => String(t.entry.id) === taskId)?.entry;
 let finishError = '';
 $: if (selectedId || taskId) finishError = '';

 async function finish(work:Project) {
  if (busy) return;
  busy = true;
  finishError = '';
  try {
   const tree = completeWorkSet(work.tree,work.visible,work.commit.id,washingtonDate());
   await saveWorkspace(work.draft.title,tree,work.draft,work.draft.revision.document_id);
  } catch (cause) { finishError = message(cause); }
  finally { busy = false; }
 }


 async function persist(work:Project,id:number,edit:TaskEdit) {
  if (busy) throw new Error('Please wait for the current change to save.');
  busy = true;
  try {
   const tree = updateTask(work.tree,work.visible,work.commit.id,id,edit);
   await saveWorkspace(work.draft.title,tree,work.draft,work.draft.revision.document_id);
  } finally { busy = false; }
 }
</script>

<div class="todos">
 {#if selectedId !== null}
  <nav class="row back" aria-label="Todo navigation">
   <a href="/todos/">← My commitments</a>
   {#if selected && taskId !== null}
    <a href={workHref(selected.id)}>← {selected.title}</a>
   {/if}
  </nav>
 {:else}
 <div class="hero">
  <div><h1>Todo List</h1><p>These are yours now. Here's what you are taking action on in Skagit. Please take action, and tell the story as you go.</p></div>
  <svg class="land" viewBox="0 0 300 108" aria-hidden="true">
   <circle cx="211" cy="30" r="20" fill="#dea751" opacity=".8"/>
   <path fill="currentColor" opacity=".15" d="M0 72L38 57L56 59L87 37L99 40L139 9L153 21L163 20L196 49L209 43L243 59L275 45L300 58V83H0Z"/>
   <path fill="var(--paper)" d="M96 42L139 9L153 21L163 20L184 40L161 29L153 33L139 20L133 29L126 27L119 37L113 33Z"/>
   <g stroke="currentColor" fill="none" stroke-width="1.15" stroke-linejoin="round"><path d="M15 68L56 59L87 37L99 40L139 9L153 21L163 20L196 49L209 43L243 59L275 45L299 58M91 51L122 34L139 10L130 36L113 49M151 27L164 43L157 41L175 54" opacity=".68"/><path d="M4 72Q38 55 79 67T163 64Q220 48 295 70M4 76Q70 63 128 73T293 71M10 85Q41 78 107 80M188 85L267 80M64 91L112 89M203 91L282 87"/><path d="M135 73Q191 76 147 82T175 92Q208 94 146 105M161 74Q218 78 166 83T198 91Q237 94 181 105"/></g>
   <g fill="currentColor"><defs><path id="rt-pine" d="M0 0L-4 12H-2L-7 22H-4L-9 32H-1V38H1V32H9L4 22H7L2 12H4Z"/></defs><use href="#rt-pine" x="33" y="39"/><use href="#rt-pine" transform="translate(48 49) scale(.72)"/><use href="#rt-pine" x="269" y="38"/><use href="#rt-pine" transform="translate(250 49) scale(.72)"/><use href="#rt-pine" transform="translate(284 46) scale(.8)"/></g>
  </svg>
 </div>
 {/if}
 {#if unavailable}<p class="alert" role="alert">Couldn’t load committed work from {unavailable} {unavailable === 1 ? 'workspace' : 'workspaces'}.</p>{/if}
 {#if allComplete}
  <section class="finished row spread" aria-label="All tasks complete">
   <div role="status">
    <h2>Congratulations! You’re all caught up.</h2>
    <p>You’ve finished every task you committed to. Ready to choose your next one?</p>
   </div>
   <a class="main" href="/enter/">Find your next task in Idea Trees →</a>
  </section>
 {/if}
 {#if selectedId !== null && !selected}
  <p role="status">{loading?'Loading Work Set…':'This Work Set is unavailable.'}</p>
 {:else if selected && taskId !== null}
  {#if focusedTask}
   {@const work = selected}
   {@const entry = focusedTask}
   {#key selected.id+'-'+entry.id}
    <article class="project single">
     <CommitmentTask {entry} isRoot={entry === work.starting} ready={work.ready} anchor={selected.id+'-'+entry.id} {busy} persist={edit=>persist(work,entry.id,edit)}/>
    </article>
   {/key}
  {:else}
   <p role="status">This task is unavailable.</p>
  {/if}
 {:else if workSets.length}
  {#if !selected}
  <section class="index" aria-label="My commitments">
   <div class="row spread"><strong class="eyebrow">My commitments</strong>
    {#if allTasks.length}<span>{completedCount} of {allTasks.length} tasks complete</span>{/if}
   </div>
   <div class="row options">
    <button aria-expanded={filtersOpen} on:click={()=>filtersOpen=!filtersOpen}>Search &amp; filters{shown.length!==visibleSets.length?" ("+shown.length+")":""}</button>
    <button on:click={()=>expanded=new Set(visibleSets.map(w=>w.id))} disabled={!visibleSets.some(w=>!expanded.has(w.id))}>Expand all</button>
    <button on:click={()=>expanded=new Set()} disabled={!visibleSets.some(w=>expanded.has(w.id))}>Collapse all</button>
    <button aria-pressed={showCompleted} on:click={toggleCompleted}>{showCompleted?'✓ ':''}Display completed tasks</button>
   </div>
   {#if filtersOpen}
  <div class="tools">
   <label class="search">
    <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
    <input type="search" placeholder="Find a Work Set" aria-label="Search by keyword" bind:value={filters.query}/>
   </label>
   <select aria-label="Filter by tag" bind:value={filters.tag}><option value="">All tags</option>
    {#each distinct(visibleSets.flatMap(w => w.tags)) as tag}<option>{tag}</option>{/each}
   </select>
   <select aria-label="Filter by location" bind:value={filters.location}><option value="">All locations</option>
    {#each distinct(visibleSets.flatMap(w => w.locations)) as location}<option>{location}</option>{/each}
   </select>
   <select aria-label="Sort Work Sets" bind:value={filters.sort}><option value="due">Due first</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
  </div>
  <div class="row spread">
   <span class="eyebrow" aria-live="polite">{shown.length} of {visibleSets.length} {visibleSets.length===1?'Work Set':'Work Sets'}</span>
   {#if filters.query || filters.tag || filters.location || filters.from || filters.to}
    <button class="plain" on:click={()=>filters=defaultFilters()}>Clear filters</button>
   {/if}
   <button class="plain" on:click={()=>{range={...filters};dates.showModal()}}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M7 2v6M17 2v6"/></svg>
    {filters.from || filters.to ? (filters.field==='due'?'Due':'Created')+' · '+(filters.from||'Any')+' – '+(filters.to||'Any') : 'Filter dates'}
   </button>
  </div>
   {/if}
   <div class="outline">
    {#each shown as work (work.id)}
     <div>
      <a class="treehead" href={workHref(work.id)}>● {work.title}{work.finished?' ✓':work.ready?' · Ready to complete':''}</a>
      {#if expanded.has(work.id)}
      {#each work.tasks as {entry,depth}}
       <div class="twig" style:margin-left={8+Math.min(depth,5)*14+'px'}>
        <a href={workHref(work.id)+'&task='+entry.id}>{entry.status==='Completed'?'✓ ':''}{enterName(entry)}</a>
       </div>
      {/each}
      {/if}
     </div>
    {/each}
   </div>
   {#if visibleSets.length && !shown.length}
    <p role="status">No Work Sets match these filters.</p>
    {#if !filtersOpen}<button on:click={()=>filters=defaultFilters()}>Clear filters</button>{/if}
   {/if}
  </section>
  {:else}
   {@const work = selected}
   {@const estimate = work.commit.timing?.estimatedMinutes}
   {@const workspace = work.draft.revision.document_id}
   <article class="project" id={work.id}>
    <div class="projecthead">
     <div>
      <div class="eyebrow">{[...work.locations,...work.tags].join(' · ') || work.draft.title}</div>
      <h1>{work.title}</h1>
      <p>{work.root.notes || work.draft.title}</p>
      {#if work.draft.meta?.onboarding}<a href={taskUrl(workspace,work.root.id)}>Original instructions</a>{/if}
     </div>
     <div class="facts">
      <div><span class="eyebrow">Est. effort</span><strong>{estimate == null?'Unspecified':formatEffort(estimate)}</strong></div>
      <div><span class="eyebrow">Due</span><strong>{work.due?dateLabel(work.due):'No date'}</strong></div>
     </div>
    </div>
    <div class="row spread story">
     <span>{work.commit.storyTitle || 'One story for this Work Set'}</span>
     <a class="main" href={storyUrl(workspace,work.commit.id)+'&from=workset'}>{work.commit.storyTitle || work.commit.storyMarkdown?'Edit':'Draft'} Work Set story</a>
    </div>
     <div class="row task-options">
      {#if work.starting}
       <a class="text-link" href={workHref(work.id)+'&task='+work.starting.id}>Work Set notes and photos</a>
      {/if}
      {#if work.tasks.length}
      <a class="main" href={workHref(work.id)+(viewTasks?'&tasks=0':'')}>{viewTasks?'Hide tasks':'View tasks'}</a>
      {/if}
      {#if viewTasks && work.tasks.some(t => t.entry.status === 'Completed')}
       <button aria-pressed={showCompleted} on:click={()=>showCompleted=!showCompleted}>{showCompleted?'✓ ':''}Display completed tasks</button>
      {/if}
     </div>
    {#if viewTasks && work.tasks.length}
     {#each work.tasks.filter(t=>showCompleted || t.entry.status !== 'Completed') as {entry} (entry.id)}
      <a class="task-link" href={workHref(work.id)+'&task='+entry.id}>
       <span>{entry.status==='Completed'?'✓ ':''}{enterName(entry)}</span><span aria-hidden="true">›</span>
      </a>
     {:else}
      <p class="task-options">All tasks are complete.</p>
     {/each}
    {/if}
   </article>
  {/if}
 {:else if loading}
  <p role="status">Loading committed work…</p>
 {:else if !unavailable}
  <p>No committed work yet. Choose work in your <a href="/enter/">Idea Trees</a>.</p>
 {/if}
 {#if selected && (taskId === null || (focusedTask && focusedTask !== selected.starting))}
  {#if selected.finished}
   <p class="finish" role="status">✓ Work Set completed</p>
  {:else if selected.ready}
   <div class="finish row spread">
    <span>{selected.title}</span>
    <button class="main" disabled={busy} on:click={()=>finish(selected!)}>Complete Work Set</button>
   </div>
   {#if finishError}<p class="alert" role="alert">{finishError}</p>{/if}
  {/if}
 {/if}
 <dialog bind:this={dates} aria-label="Filter dates">
  <form on:submit|preventDefault={()=>{filters={...range};dates.close()}}>
   <h2>Filter dates</h2>
   <label>Date field<select bind:value={range.field}><option value="due">Due date</option><option value="created">Date created</option></select></label>
   <label>From<input type="date" bind:value={range.from} max={range.to || undefined}/></label>
   <label>Through<input type="date" bind:value={range.to} min={range.from || undefined}/></label>
   <div class="sheetfoot"><button type="button" on:click={()=>dates.close()}>Cancel</button><button class="main">Apply dates</button></div>
  </form>
 </dialog>
</div>

<style>
.todos{--paper:light-dark(#f8f7f2,#18211d);--sheet:light-dark(#fffefa,#222e27);--ink:light-dark(#233e30,#edf1e6);--soft:light-dark(#57685c,#b3c3b8);--edge:light-dark(#d9ded2,#435349);--pale:light-dark(#edf1e6,#2b3d31);--brand:light-dark(#2b513e,#b5d9b8);--on:light-dark(#fff,#142e20);--grey:light-dark(#f0f0ed,#343d38);--ash:light-dark(#505853,#d1d7d2);--serif:"Iowan Old Style",Palatino,Georgia,serif;background:var(--paper);color:var(--ink);font:14px/1.46 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;container:todos / inline-size;border-radius:14px;padding:0 3% 24px;overflow-wrap:anywhere;border:1px solid var(--edge)}
.todos *{box-sizing:border-box}
.todos :is(h1,h2,p){margin:0;color:inherit}
.todos :is(h1,h2){font:normal 29px/1.14 var(--serif);letter-spacing:-.65px}
.todos h1{font-size:clamp(32px,5cqw,45px);letter-spacing:-1.4px}
.todos :is(button,input,select){font:inherit;color:inherit}
.todos button{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;background:var(--sheet);border:1px solid var(--edge);border-radius:8px;font-size:13px;font-weight:500;line-height:1.35;cursor:pointer}
.todos button:hover{border-color:var(--brand);background:var(--pale)}
.todos button.main{color:var(--on);background:var(--brand);border-color:var(--brand)}
.todos .spread{justify-content:space-between}
.todos .plain{background:transparent;border-color:transparent;padding:7px}
.todos .hero{display:flex;align-items:center;gap:12px;padding:23px 0 19px}
.todos .hero p{margin-top:7px;max-width:54ch;color:var(--soft);font-size:14px;line-height:1.6}
.todos .land{width:32%;max-width:270px;flex-shrink:0;margin-left:auto;color:var(--brand)}
.todos .eyebrow{font-size:10.5px;line-height:1.5;text-transform:uppercase;letter-spacing:1.4px;font-weight:650;color:var(--soft)}
.todos .index{padding:15px 20px 17px;background:var(--pale);border-radius:12px}
.todos .outline{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin-top:7px}
.todos .outline a{align-items:center;color:inherit;text-decoration:none;background:none;border:0;display:flex;text-align:left;justify-content:flex-start;padding:3px 0;font-size:13px}
.todos .outline a:hover{text-decoration:underline;text-underline-offset:3px}
.todos .outline .treehead{font-weight:650;font-size:14px;gap:8px}
.todos .twig{position:relative;margin-left:8px;padding-left:18px}
.todos .twig:before{content:"";position:absolute;left:0;top:0;height:100%;width:14px;border-left:1px solid var(--soft)}
.todos .twig:last-child:before{height:50%}
.todos .twig:after{content:"";position:absolute;left:0;top:50%;width:12px;border-top:1px solid var(--soft)}
.todos .tools{display:grid;grid-template-columns:minmax(150px,1.8fr) 1fr 1.12fr 1.1fr;gap:8px;margin:17px 0}
.todos input,.todos select{display:block;width:100%;min-width:0;border:1px solid var(--edge);border-radius:8px;background:var(--sheet);padding:10px;font-size:13px}
.todos select{margin:0;height:41px;cursor:pointer}
.todos .search{margin:0;min-width:0;position:relative;display:flex;align-items:center;grid-column:span 1}
.todos .search svg{position:absolute;left:12px;color:var(--soft)}
.todos .search input{margin:0;padding-left:35px;height:41px}
.todos .project{margin-top:14px;background:var(--sheet);border:1px solid var(--edge);border-radius:13px;scroll-margin-top:6rem}
.todos .projecthead{padding:18px 20px 15px;display:grid;grid-template-columns:1fr auto;gap:14px}
.todos .projecthead p{color:var(--soft);font-size:13px;line-height:1.55}
.todos .facts{display:flex;align-items:center;gap:20px}
.todos .facts strong{display:block;font-size:14px;margin-top:4px;font-weight:600;white-space:nowrap}
.todos dialog{border:1px solid var(--edge);border-radius:15px;background:var(--sheet);color:var(--ink);width:min(490px,94%);max-height:90dvh;margin:auto;padding:22px;box-shadow:0 18px 70px #0d251d40;overflow:auto}
.todos dialog::backdrop{background:#112c2290}
.todos dialog h2{font-size:27px;margin:8px 0 10px}
.todos dialog label{display:block;font-weight:550;margin:15px 0 6px}
.todos .sheetfoot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px;flex-wrap:wrap}
 .todos .row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
 .todos .index span,.story{font-size:12px;color:var(--soft)}
 .todos .story{padding:0 20px 15px}
 .todos .main{display:inline-flex;background:var(--brand);color:var(--on);border-radius:8px;padding:9px 13px;font-size:13px;font-weight:550;text-decoration:none}
 .todos a.main:hover{text-decoration:underline}
 .outline>div,.projecthead>div{min-width:0}
 .todos button{white-space:normal;max-width:100%}
 @container todos (max-width:750px){
  .todos .projecthead{grid-template-columns:1fr;gap:10px}
  .todos .facts{flex-wrap:wrap;gap:6px 18px}
  .todos .facts>div{display:flex;align-items:center;gap:7px}
  .todos .facts strong{margin:0;font-size:13px}
  .todos .tools{grid-template-columns:repeat(2,minmax(0,1fr))}
 }
 @container todos (max-width:590px){
  .todos .land{display:none}
  .todos .outline{grid-template-columns:1fr}
  .todos .hero{padding:18px 0}
  .todos .projecthead,.todos .index{padding:14px}
  .todos .story{padding:0 14px 14px}
 }
 @media(pointer:coarse){.todos button,.todos .outline a{min-height:44px}.todos input,.todos select{font-size:16px}}
 .todos .options{margin-top:10px;gap:6px}
 .todos .options button{font-size:12px;padding:7px 10px}
 .todos .options button[aria-pressed=true]{background:var(--brand);color:var(--on)}
 .todos .options button:disabled{opacity:.5;cursor:default}
 .todos .back{padding:18px 0 4px;gap:16px}
 .back a,.task-link{color:var(--brand);text-decoration:none}
 .back a:hover,.task-link:hover{text-decoration:underline}
 .todos .task-options{padding:0 20px 16px}
 .todos .task-options button[aria-pressed=true]{background:var(--pale)}
 .task-link{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--edge);padding:14px 20px;font-weight:600}
 .task-link:hover{background:var(--pale)}
 .single{overflow:hidden}
 .todos .finished{margin:12px 0 18px;padding:20px;background:var(--pale);border-radius:12px;gap:16px}
 .todos .finished p{margin-top:6px;color:var(--soft)}
 .todos .finish{margin-top:14px;padding:16px 20px;background:var(--pale);border-radius:12px;font-weight:600}
</style>
