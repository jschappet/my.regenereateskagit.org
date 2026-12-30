import * as d3 from 'd3';
import {activities,eventId,eventReport,activityUrl} from './storming-activities.mjs';

export const ledgerWorkId=(workspace,work)=>'work-set:'+workspace+':'+work;

// Reuse the report's attribution rules and the ledger's workspace-scoped IDs.
// Each repeat has its own Work Set, even when the prompt and title are identical.
export function withEventStories(graph,documents){
 const nodes=new Map(graph.nodes.map(node=>[node.id,node]));
 const edges=[...graph.edges];
 const workIds=new Set();
 const event='event:'+eventId;
 const sources=new Map(documents.filter(d=>d.doc_type==='enter_workspace')
  .map(d=>[d.revision.document_id,d]));
 function connectWork(id){
  if(workIds.has(id))return;
  workIds.add(id);
  if(!nodes.has(event))nodes.set(event,{id:event,node_type:'event',title:'Storming the Sound',revision_id:eventId});
  edges.push({id:event+':'+id,from:event,to:id,relation:'includes_work_set'});
 }
 for(const node of graph.nodes){
  if(node.node_type==='work_set' && node.eventId===eventId)connectWork(node.id);
 }
 for(const row of eventReport(documents)){
  if(row.source==='Check links' || !row.workspace || !row.document)continue;
  const story=nodes.get(row.document);
  if(!story?.revision_id || story.node_type!=='experiment')continue;
  const source=sources.get(row.workspace);
  if(source && source.submitted_by!==row.user)continue;
  const item=activities.find(activity=>activity.id===row.work);
  const id=ledgerWorkId(row.workspace,row.work);
  const work=nodes.get(id);
  if(work?.eventId && work.eventId!==row.event)continue;
  if(!work){
   // Recorded submissions survive a missing private workspace. Legacy keys
   // alone cannot confirm a missing Work Set.
   if(row.source!=='Recorded')continue;
   nodes.set(id,{id,node_type:'work_set',title:item.title,revision_id:story.revision_id});
  }
  connectWork(id);
  nodes.set(story.id,{...story,eventStory:true,...(work?{href:activityUrl(item,row.workspace)}:{})});
  edges.push({id:id+':'+story.id,from:id,to:story.id,
   relation:row.source==='Recorded'?'produced_story':'produced_story_inferred'});
 }
 return {...graph,nodes:[...nodes.values()],edges};
}

export function relationLabel(relation){
 if(relation==='produced_story_inferred')return 'produced story (inferred)';
 return relation.replace(/_/g,' ');
}

export function experimentConnections(graph,focus=''){
 const nodes=new Map(graph.nodes.filter(node=>node.revision_id).map(node=>[
  node.id,
  node.node_type==='experiment'&&graph.feedback_counts
   ? {...node,feedbackCount:graph.feedback_counts[node.id]??0}
   : node,
 ]));
 const experiments=[...nodes.values()].filter(node=>node.node_type==='experiment');
 const events=[...nodes.values()].filter(node=>node.node_type==='event');
 const stories=experiments.filter(node=>node.eventStory);
 const ideas=[...nodes.values()].filter(node=>node.node_type==='idea');
 const ideaTrees=[...nodes.values()].filter(node=>node.node_type==='enter_workspace');
 const workSets=[...nodes.values()].filter(node=>node.node_type==='work_set');
 const experimentIds=new Set(experiments.map(node=>node.id));
 const startingIds=new Set([...events,...experiments,...ideas,...ideaTrees,...workSets].map(node=>node.id));
 const links=graph.edges.map(edge=>({source:edge.from,target:edge.to,relation:edge.relation}));
 for(const {source,relation,target} of graph.references){
  if(!experimentIds.has(source)||!target.document_id||!target.invitation_id)continue;
  if(!nodes.has(target.document_id)){
   nodes.set(target.document_id,{
    id:target.document_id,title:target.title||'Original experiment',node_type:'experiment',
    invitation_id:target.invitation_id,
   });
  }
  links.push({source,target:target.document_id,relation});
 }
 const cascadeLinks=new Set();
 // Keep both hops visible from either end without pulling in sibling stories.
 const focused=nodes.get(focus);
 if(focused?.eventStory || focused?.node_type==='event'){
  const fromEvent=focused.node_type==='event';
  const workIds=new Set(links.filter(link=>fromEvent
   ? link.source===focus && link.relation==='includes_work_set'
   : link.target===focus && link.relation.startsWith('produced_story'))
   .map(link=>fromEvent?link.target:link.source));
  for(const link of links){
   if(fromEvent ? workIds.has(link.source) && link.relation.startsWith('produced_story')
    : workIds.has(link.target) && link.relation==='includes_work_set')cascadeLinks.add(link);
  }
 }
 if(nodes.get(focus)?.node_type==='idea'){
  const descendants=new Map();
  for(const link of links){
   if(nodes.get(link.source)?.node_type!=='experiment'||!['grew_from','part_of'].includes(link.relation))continue;
   if(!descendants.has(link.target))descendants.set(link.target,[]);
   descendants.get(link.target).push(link);
  }
  const visited=new Set([focus]);
  let level=[focus];
  for(let depth=0;depth<3&&level.length;depth++){
   const next=[];
   for(const id of level){
    for(const link of descendants.get(id)??[]){
     cascadeLinks.add(link);
     if(visited.has(link.source))continue;
     visited.add(link.source);
     next.push(link.source);
    }
   }
   level=next;
  }
 }
 const seen=new Set();
 const visibleLinks=links.filter(link=>{
  if(!nodes.has(link.source)||!nodes.has(link.target))return false;
  if(focus ? link.source!==focus&&link.target!==focus&&!cascadeLinks.has(link)
   : !startingIds.has(link.source)&&!startingIds.has(link.target))return false;
  const key=JSON.stringify([link.source,link.target,link.relation]);
  if(seen.has(key))return false;
  seen.add(key);
  return true;
 });
 const ids=new Set(focus?[focus]:startingIds);
 for(const link of visibleLinks){
  ids.add(link.source);
  ids.add(link.target);
 }
 return {events,stories,experiments:experiments.filter(node=>!node.eventStory),ideas,ideaTrees,workSets,nodes:[...nodes.values()].filter(node=>ids.has(node.id)),links:visibleLinks};
}

export function feedbackLabel(count){
 return `${count.toLocaleString()} feedback ${count===1?'submission':'submissions'}`;
}

export function renderConnections(element,sourceNodes,sourceLinks){
 const svg=d3.select(element);svg.selectAll('*').remove();
 const width=1000,height=580;
 svg.attr('viewBox',`0 0 ${width} ${height}`);
 const nodes=sourceNodes.map(n=>({...n})),links=sourceLinks.map(l=>({...l}));
 svg.append('title').text('Workspace connections');
 const titles=new Map(nodes.map(node=>[node.id,node.title]));
 svg.append('defs').append('marker').attr('id','ledger-connection-arrow').attr('viewBox','0 -5 10 10').attr('refX',24).attr('refY',0).attr('markerWidth',6).attr('markerHeight',6).attr('orient','auto').append('path').attr('d','M0,-5L10,0L0,5').attr('fill','#8a9d7c');
 const group=svg.append('g');
 const zoom=d3.zoom().scaleExtent([0.4,3]).on('zoom',event=>group.attr('transform',event.transform));
 svg.call(zoom).on('dblclick.zoom',null);
 const link=group.append('g').selectAll('path').data(links).join('path').attr('fill','none').attr('stroke','#839c79').attr('stroke-width',2).attr('stroke-opacity',0.65).attr('marker-end','url(#ledger-connection-arrow)');
 link.append('title').text(d=>`${titles.get(d.source)} → ${titles.get(d.target)}: ${relationLabel(d.relation)}`);
 const simulation=d3.forceSimulation(nodes).force('link',d3.forceLink(links).id(d=>d.id).distance(170)).force('charge',d3.forceManyBody().strength(-650)).force('center',d3.forceCenter(width/2,height/2)).force('collision',d3.forceCollide(65));
 const node=group.append('g').selectAll('g').data(nodes).join('g').call(d3.drag().on('start',(event,d)=>{if(!event.active)simulation.alphaTarget(0.3).restart();d.fx=d.x;d.fy=d.y;}).on('drag',(event,d)=>{d.fx=event.x;d.fy=event.y;}).on('end',(event,d)=>{if(!event.active)simulation.alphaTarget(0);d.fx=null;d.fy=null;}));
 node.append('circle').attr('r',d=>d.node_type==='event'?21:d.node_type==='experiment'?17:11)
  .attr('fill',d=>d.eventStory?'#f4ce78':({
   event:'#8863bd',experiment:'#dce6cf',enter_workspace:'#0d83ae',work_set:'#dd5a54'
  }[d.node_type]??'#eaddbb')).attr('stroke','#8b9d7c');
 node.append('text').attr('text-anchor','middle').attr('dy',34).attr('fill','#53644c').attr('font-size',15)
  .text(d=>d.title.length>30?d.title.slice(0,29)+'…':d.title);
 node.filter(d=>d.feedbackCount!==undefined).append('text')
  .attr('text-anchor','middle').attr('dominant-baseline','central').attr('fill','#314832')
  .attr('font-weight',700).attr('font-size',d=>d.feedbackCount<1000?15:10)
  .text(d=>d.feedbackCount.toLocaleString());
 node.append('title').text(d=>d.feedbackCount===undefined?d.title:`${d.title} · ${feedbackLabel(d.feedbackCount)}`);
 simulation.on('tick',()=>{
  node.attr('transform',d=>`translate(${d.x=Math.max(65,Math.min(width-65,d.x))},${d.y=Math.max(55,Math.min(height-55,d.y))})`);
  link.attr('d',(d,i)=>{if(d.source.id===d.target.id)return `M${d.source.x},${d.source.y}c75,-90 75,90 0,0`;const dx=d.target.x-d.source.x,dy=d.target.y-d.source.y,r=Math.sqrt(dx*dx+dy*dy)+i*12;return `M${d.source.x},${d.source.y}A${r},${r} 0 0,1 ${d.target.x},${d.target.y}`;});
 });
 return ()=>{simulation.stop();svg.on('.zoom',null);};
}
