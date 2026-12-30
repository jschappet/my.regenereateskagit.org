<script lang="ts">
 import {onMount} from 'svelte';
 import {api,documents,graph,message} from '$lib/workspace';
 import {documentUrl} from '$lib/document-links.mjs';
 import LedgerGraph from '$lib/LedgerGraph.svelte';
 import {experimentConnections,relationLabel,ledgerWorkId,withEventStories} from '$lib/ledger-graph.mjs';
 import type {Draft,Graph} from '$lib/types';
 import {readWorkspaceTree,workspaceType,workspaceUrl,workSetName,workSetUrl} from '../enter/workspaces';

 let loading=true, error='', focus='', graphVersion=0;
 $: connections=experimentConnections(withWorkspaces($graph,$documents),focus);
 $: focusedNode=connections.nodes.find(node=>node.id===focus);
 $: nodesById=new Map(connections.nodes.map(node=>[node.id,node]));

 function withWorkspaces(source:Graph,docs:Draft[]):Graph{
  const nodes: (Graph['nodes'][number] & {href?:string;eventId?:string})[]=[...source.nodes];
  const edges=[...source.edges];
  const known=new Set(nodes.map(node=>node.id));

  for(const draft of docs){
   if(draft.doc_type!==workspaceType)continue;
   const {document_id:id,revision_id}=draft.revision;
   if(!known.has(id)){
    nodes.push({id,revision_id,title:draft.title,node_type:workspaceType});
    known.add(id);
   }
   try{
    const tree=readWorkspaceTree(draft);
    const entries=new Map(tree.entries.map(entry=>[entry.id,entry]));
    for(const commit of tree.commits??[]){
     if(!commit?.id)continue;
     const workSetId=ledgerWorkId(id,commit.id);
     if(known.has(workSetId))continue;
     known.add(workSetId);
     nodes.push({
      id:workSetId,revision_id,title:workSetName(commit,entries.get(commit.startingEnterId)?.interest),
      node_type:'work_set',eventId:commit.eventId,href:workSetUrl(id,commit.id),
     });
     edges.push({id:workSetId,from:workSetId,to:id,relation:'part_of'});
    }
   }catch{
    // Keep the Idea Tree visible if its saved data cannot be read.
   }
  }

  return withEventStories({...source,nodes,edges},docs);
 }

 async function load(){
  loading=true;
  error='';
  try{
   const result=await api.call<Graph>('content_graph');
   if(!result)throw new Error('The server did not return Ledger connections.');
   if(!withWorkspaces(result,$documents).nodes.some(node=>node.id===focus))focus='';
   graph.set(result);
  }catch(e){error=message(e);}
  finally{loading=false;}
 }
 onMount(()=>{void load();});

 function nodeUrl(node:{id:string;node_type:string;href?:string;invitation_id?:string}|undefined,docs:Draft[]){
  if(!node)return null;
  if(node.node_type===workspaceType)return workspaceUrl(node.id);
  return node.href ?? documentUrl(node.id,docs) ?? (node.invitation_id ? '/invitations/?id='+encodeURIComponent(node.invitation_id) : null);
 }
</script>

<svelte:head><title>Ledger · Regenerate Skagit</title></svelte:head>
<div class="page-heading">
 <h1>Ledger</h1>
 <p>Trace stories to their Work Sets and Events, or explore experiments and Idea Trees.</p>
</div>

{#if error}
 <p class="alert" role="alert">{error}</p>
 <button class="button" on:click={load}>Try again</button>
{:else if loading}
 <p role="status">Loading Ledger connections…</p>
{:else if connections.nodes.length}
 <div class="ledger-toolbar">
  <label>Start from
   <select bind:value={focus}>
    <option value="">All connections</option>
    {#if connections.events.length}
     <optgroup label="Events">
      {#each connections.events as event (event.id)}
       <option value={event.id}>{event.title}</option>
      {/each}
     </optgroup>
    {/if}
    {#if connections.stories.length}
     <optgroup label="Event stories">
      {#each connections.stories as story (story.id)}
       <option value={story.id}>{story.title}</option>
      {/each}
     </optgroup>
    {/if}
    {#if connections.experiments.length}
     <optgroup label="Experiments">
      {#each connections.experiments as experiment (experiment.id)}
       <option value={experiment.id}>{experiment.title}</option>
      {/each}
     </optgroup>
    {/if}
    {#if connections.ideas.length}
     <optgroup label="Ideas">
      {#each connections.ideas as idea (idea.id)}
       <option value={idea.id}>{idea.title}</option>
      {/each}
     </optgroup>
    {/if}
    {#if connections.ideaTrees.length}
     <optgroup label="Idea Trees">
      {#each connections.ideaTrees as tree (tree.id)}
       <option value={tree.id}>{tree.title}</option>
      {/each}
     </optgroup>
    {/if}
    {#if connections.workSets.length}
     <optgroup label="Work Sets">
      {#each connections.workSets as workSet (workSet.id)}
       <option value={workSet.id}>{workSet.title}</option>
      {/each}
     </optgroup>
    {/if}
   </select>
  </label>
  <button class="button secondary" on:click={()=>graphVersion++}>Reset graph</button>
 </div>
 <div class="panel ledger-stage">
  {#key graphVersion}<LedgerGraph nodes={connections.nodes} links={connections.links}/>{/key}
 </div>
 <p class="fine">Purple circles are Events, red circles are Work Sets, and gold circles are stories. Green circles are experiments and turquoise circles are Idea Trees.{#if $graph.feedback_counts} The number inside a circle is the feedback received for that experiment.{/if} Drag circles to move them, or scroll to zoom.</p>
 <details class="ledger-tables" open>
  <summary>Connections</summary>
  {#if focusedNode && nodeUrl(focusedNode,$documents)}<p><a class="text-link" href={nodeUrl(focusedNode,$documents)}>Open {focusedNode.title}</a></p>{/if}
  {#if connections.links.length}
   <div class="ledger-table-wrap">
    <table>
     <thead><tr><th scope="col">From</th><th scope="col">Connection</th><th scope="col">To</th></tr></thead>
     <tbody>
      {#each connections.links as link}
       {@const source=nodesById.get(link.source)}
       {@const target=nodesById.get(link.target)}
       {@const sourceUrl=nodeUrl(source,$documents)}
       {@const targetUrl=nodeUrl(target,$documents)}
       <tr>
        <td>{#if sourceUrl}<a href={sourceUrl}>{source?.title}</a>{:else}{source?.title}{/if}</td>
        <td>{relationLabel(link.relation)}</td>
        <td>{#if targetUrl}<a href={targetUrl}>{target?.title}</a>{:else}{target?.title}{/if}</td>
       </tr>
      {/each}
     </tbody>
    </table>
   </div>
  {:else}
   <p>No connections recorded for this selection yet.</p>
  {/if}
 </details>
{:else}
 <div class="empty-card"><h2>No Ledger entries yet</h2><a class="button secondary" href="/library/">Visit your library</a></div>
{/if}
