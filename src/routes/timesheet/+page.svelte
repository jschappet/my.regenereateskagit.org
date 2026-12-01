<script lang="ts">
 import {onMount} from 'svelte';
 import {api,documents,graph,loadingDocuments,message,notify,refreshDocuments,session,workspaceError} from '$lib/workspace';
 import {todoExperiments} from '$lib/todo-actions';
 import {activityLabels,timesheetCsv,timesheetRows,washingtonDate} from '$lib/timesheet.mjs';
 import type {WorkEvent} from '$lib/types';

 const today=washingtonDate();
 const hoursFormat=new Intl.NumberFormat('en-US',{maximumFractionDigits:4});
 let month=today.slice(0,7), date=today, experimentId='', category='volunteer', activityFilter='all';
 let description='', organization='', contact='', reportName='', minutes:number|undefined;
 let busy=false, error='', pending:{key:string;id:string}|undefined;
 let refreshing=true;
 let rows:ReturnType<typeof timesheetRows>;

 $: experiments=todoExperiments($documents,$session.profile?.user?.id);
 $: monthlyRows=timesheetRows($graph,month);
 $: rows=activityFilter==='all'?monthlyRows:monthlyRows.filter(row=>row.category===activityFilter);
 $: totals=rows.reduce((sum,row)=>{
  sum[row.category]+=row.hours;
  sum.all+=row.hours;
  return sum;
 },{all:0,paid_work:0,volunteer:0,other:0});
 $: profileName=$session.profile?.user?.display_name?.trim()||'';
 $: name=reportName.trim()||profileName;
 $: period=/^\d{4}-\d{2}$/.test(month)
  ? new Date(month+'-01T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'long',timeZone:'UTC'})
  : '';

 onMount(async()=>{
  if (!$loadingDocuments) {
   try { await refreshDocuments(); } catch { /* The workspace displays the refresh error. */ }
  }
  refreshing=false;
 });

 async function record(){
  if (busy) return;
  const experiment=experiments.find(doc=>doc.revision.document_id===experimentId);
  if (!experiment || !date || date>washingtonDate() || !minutes || !Number.isSafeInteger(minutes) ||
      minutes<1 || minutes>1440 || !description.trim() || !organization.trim()) {
   error='Select an experiment and enter a work date, duration, activity description, and organization.';
   return;
  }
  const payload={
   revision_id:experiment.revision.revision_id,
   occurred_at:date+'T20:00:00Z',
   description:description.trim(), hours:minutes/60, activity:category,
   details:{duration_minutes:minutes,organization:organization.trim(),contact:contact.trim()},
  };
  const key=JSON.stringify(payload);
  if (pending?.key!==key) pending={key,id:crypto.randomUUID()};
  busy=true;
  error='';
  try {
   const saved=await api.call<WorkEvent>('content_record_work',{id:experiment.id},{...payload,event_id:pending.id});
   if (!saved) throw new Error('Heron did not confirm the entry. Retry to check whether it was saved.');
   graph.update(current=>({...current,work:[...current.work.filter(entry=>entry.id!==saved.id),saved]}));
   month=date.slice(0,7);
   if (activityFilter!=='all') activityFilter=category;
   pending=undefined;
   description='';
   minutes=undefined;
   notify('Time recorded.');
  } catch (reason) { error=message(reason); }
  finally { busy=false; }
 }

 function download(){
  const url=URL.createObjectURL(new Blob(['\uFEFF',timesheetCsv(name,rows)],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='heron-timesheet-'+month+'.csv';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
</script>

<svelte:head><title>Timesheet · Regenerate Skagit</title></svelte:head>

<div class="timesheet">
 <div class="page-heading"><h1>Timesheet</h1></div>
 <section class="panel controls" aria-label="Report options">
  <div class="row wrap">
   <label>Name on report <input bind:value={reportName} placeholder={profileName || 'Full name'} /></label>
   <label>Reporting month <input type="month" bind:value={month} /></label>
   <label>Show activity
    <select bind:value={activityFilter}>
     <option value="all">All activities</option>
     {#each Object.entries(activityLabels) as [value,label]}<option {value}>{label}</option>{/each}
    </select>
   </label>
   <button class="button" on:click={download} disabled={!rows.length || refreshing || $loadingDocuments || !!$workspaceError}>Download CSV</button>
   <button class="button" on:click={()=>window.print()} disabled={!rows.length || refreshing || $loadingDocuments || !!$workspaceError}>Print / save PDF</button>
  </div>
 </section>

 <section class="panel report" aria-label="Monthly timesheet">
  <h2>{period || 'Select a month'}</h2>
  <p>{name || 'Workspace member'} · Self-reported hours · Pacific time</p>
  {#if $session.profile?.preview}<p>Sample workspace data</p>{/if}
  {#if refreshing || $loadingDocuments}
   <p role="status">Loading your work records…</p>
  {:else if $workspaceError}
   <p>Your work records could not be loaded. <button class="button" on:click={()=>refreshDocuments().catch(()=>{})}>Retry</button></p>
  {:else if period}
   <dl class="totals">
    {#if activityFilter==='all'}<div><dt>Total hours</dt><dd>{hoursFormat.format(totals.all)}</dd></div>{/if}
    {#each Object.entries(activityLabels) as [value,label]}
     {#if activityFilter==='all' || activityFilter===value}
      <div><dt>{label}</dt><dd>{hoursFormat.format(totals[value as keyof typeof activityLabels])}</dd></div>
     {/if}
    {/each}
   </dl>
   {#if rows.length}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll the table.) -->
    <div class="table-scroll" role="region" aria-label="Work entries" tabindex="0">
     <table>
      <thead><tr><th scope="col">Date</th><th scope="col">Activity</th><th scope="col">Work performed</th><th scope="col">Organization / contact</th><th scope="col">Hours</th></tr></thead>
      <tbody>
       {#each rows as row (row.id)}
        <tr>
         <td>{row.date}</td><td>{activityLabels[row.category]}</td>
         <td>{row.description}{#if row.project}<div class="fine">{row.project}</div>{/if}</td>
         <td>{row.organization || '—'}{#if row.contact}<div class="fine">{row.contact}</div>{/if}</td>
         <td>{hoursFormat.format(row.hours)}</td>
        </tr>
       {/each}
      </tbody>
     </table>
    </div>
   {:else}
    <p>No hours match this month and activity.</p>
   {/if}
  {/if}
 </section>

 <section class="panel entry">
  <h2>Record hours</h2>
  {#if experiments.length}
   <form on:submit|preventDefault={record}>
    <fieldset disabled={busy}>
     <div class="fields">
      <label>Experiment<select bind:value={experimentId} required><option value="">Choose an experiment</option>{#each experiments as experiment}<option value={experiment.revision.document_id}>{experiment.title}</option>{/each}</select></label>
      <label>Activity<select bind:value={category}><option value="volunteer">Volunteer / community service</option><option value="paid_work">Paid work</option></select></label>
      <label>Work date<input type="date" bind:value={date} max={today} required /></label>
      <label>Minutes worked<input type="number" min="1" max="1440" step="1" bind:value={minutes} required /></label>
      <label>Organization or employer<input bind:value={organization} required /></label>
      <label>Verification contact (optional)<input bind:value={contact} placeholder="Name and work email or phone" /></label>
     </div>
     <label>Work performed<textarea rows="3" bind:value={description} required></textarea></label>
     {#if error}<p class="alert" role="alert">{error}</p>{/if}
     <button class="button primary">{busy?'Saving…':'Record hours'}</button>
    </fieldset>
   </form>
  {:else}
   <p>Create an experiment to start recording paid work or volunteer hours.</p>
  {/if}
 </section>

 <p class="fine guidance">Completed Heron actions appear as uncategorized hours on the date they were marked complete. Use this personal record alongside any documentation requested by Washington Apple Health. Review <a href="https://www.hca.wa.gov/free-or-low-cost-health-care/i-need-medical-dental-or-vision-care/apple-health-medicaid-work-requirements">HCA’s work requirements</a> and <a href="https://www.irs.gov/publications/p526">IRS guidance on volunteering</a>.</p>
</div>

<style>
 .timesheet { display:grid; gap:1rem; }
 .page-heading, h2 { margin:0; }
 .fields, .totals { display:grid; gap:1rem; grid-template-columns:repeat(auto-fit,minmax(min(100%, 12rem),1fr)); }
 fieldset { border:0; padding:0; margin:0; min-inline-size:0; }
 .totals dd { margin:0; font-size:1.4rem; font-weight:700; }
 .controls .row { align-items:end; }
 .table-scroll { overflow-x:auto; }
 table { width:100%; border-collapse:collapse; }
 th, td { padding:.65rem; text-align:left; vertical-align:top; border-bottom:1px solid #d5dbd7; overflow-wrap:anywhere; }
 td:first-child, td:last-child { white-space:nowrap; }
 th:last-child, td:last-child { text-align:right; }
 @media print {
  :global(body:has(.timesheet) .sidebar),
  :global(body:has(.timesheet) .topbar),
  :global(body:has(.timesheet) .app-footer),
  :global(body:has(.timesheet) .toast),
  .controls, .entry, .guidance { display:none !important; }
  :global(body:has(.timesheet) .app-frame),
  :global(body:has(.timesheet) .app-main),
  :global(body:has(.timesheet) .main-content) { display:block; margin:0; padding:0; width:auto; max-width:none; min-height:0; }
  .report { border:0; padding:0; box-shadow:none; background:white; color:black; }
  .table-scroll { overflow:visible; }
  tr { break-inside:avoid; }
 }
</style>
