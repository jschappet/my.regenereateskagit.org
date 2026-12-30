import test from 'node:test';
import assert from 'node:assert/strict';
import {experimentConnections} from '../src/lib/ledger-graph.mjs';

const graph={
 nodes:[
  {id:'experiment',node_type:'experiment',revision_id:'r1'},
  {id:'followup',node_type:'experiment',revision_id:'r5'},
  {id:'independent',node_type:'experiment',revision_id:'r2'},
  {id:'interest',node_type:'interest',revision_id:'r3'},
  {id:'story',node_type:'story',revision_id:'r4'},
 ],
 edges:[
  {from:'followup',to:'experiment',relation:'grew_from'},
  {from:'experiment',to:'interest',relation:'grew_from'},
  {from:'story',to:'experiment',relation:'part_of'},
  {from:'story',to:'interest',relation:'related_to'},
 ],
 references:[
  {source:'experiment',relation:'grew_from',target:{document_id:'original',invitation_id:'accepted'}},
  {source:'experiment',relation:'grew_from',target:{document_id:'private'}},
 ],
};

test('the ledger shows named experiments and their recorded connections',()=>{
 const result=experimentConnections(graph);
 assert.deepEqual(result.nodes.map(node=>node.id),['experiment','followup','independent','interest','story','original']);
 assert.deepEqual(result.links.map(link=>[link.source,link.target,link.relation]),[
  ['followup','experiment','grew_from'],
  ['experiment','interest','grew_from'],
  ['story','experiment','part_of'],
  ['experiment','original','grew_from'],
 ]);
});

test('focusing an experiment includes both directions and keeps isolated experiments visible',()=>{
 assert.equal(experimentConnections(graph,'experiment').links.length,4);
 const isolated=experimentConnections(graph,'independent');
 assert.deepEqual(isolated.nodes.map(node=>node.id),['independent']);
 assert.deepEqual(isolated.links,[]);
});

test('chart counts are attached only to owned experiments, including those with zero feedback',()=>{
 const result=experimentConnections({...graph,feedback_counts:{experiment:3}});
 assert.deepEqual(result.nodes.map(node=>[node.id,node.feedbackCount]),[
  ['experiment',3],['followup',0],['independent',0],['interest',undefined],
  ['story',undefined],['original',undefined],
 ]);
});

test('ideas are available as starting points, with or without experiment connections',()=>{
 const idea={id:'idea',node_type:'idea',revision_id:'r6'};
 const isolated={id:'isolated-idea',node_type:'idea',revision_id:'r7'};
 const source={...graph,nodes:[...graph.nodes,idea,isolated],edges:[
  ...graph.edges,{from:'experiment',to:'idea',relation:'grew_from'},
 ]};
 assert.deepEqual(experimentConnections(source).ideas,[idea,isolated]);
 const focused=experimentConnections(source,'idea');
 assert.deepEqual(focused.nodes.map(node=>node.id),['experiment','followup','idea']);
 assert.deepEqual(focused.links,[
  {source:'followup',target:'experiment',relation:'grew_from'},
  {source:'experiment',target:'idea',relation:'grew_from'},
 ]);
 assert.deepEqual(experimentConnections({nodes:[isolated],edges:[],references:[]}).nodes,[isolated]);
});

test('an idea shows three levels of downstream experiments across branches',()=>{
 const idea={id:'idea',node_type:'idea',revision_id:'r1'};
 const experiments=['first','second','third','fourth','branch','unrelated'].map(id=>({
  id,node_type:'experiment',revision_id:id,
 }));
 const edges=[
  {from:'first',to:'idea',relation:'grew_from'},
  {from:'second',to:'first',relation:'grew_from'},
  {from:'third',to:'second',relation:'part_of'},
  {from:'fourth',to:'third',relation:'grew_from'},
  {from:'branch',to:'first',relation:'grew_from'},
  {from:'first',to:'second',relation:'grew_from'},
  {from:'unrelated',to:'second',relation:'alongside'},
 ];
 const result=experimentConnections({nodes:[idea,...experiments],edges,references:[]},'idea');
 assert.deepEqual(result.nodes.map(node=>node.id),['idea','first','second','third','branch']);
 assert.deepEqual(result.links.map(link=>[link.source,link.target]),[
  ['first','idea'],['second','first'],['third','second'],['branch','first'],['first','second'],
 ]);
});

test('Idea Trees and Work Sets appear in the graph and can be focused independently',()=>{
 const tree={id:'workspace',revision_id:'revision',title:'Garden',node_type:'enter_workspace'};
 const workSet={id:'work-set:workspace:garden',revision_id:'revision',title:'Prepare the beds',node_type:'work_set'};
 const isolated={...tree,id:'empty-workspace',title:'An Idea Tree without Work Sets'};
 const source={
  nodes:[tree,workSet,isolated],
  edges:[{from:workSet.id,to:tree.id,relation:'part_of'}],
  references:[]
 };
 const result=experimentConnections(source);
 assert.deepEqual(result.ideaTrees,[tree,isolated]);
 assert.deepEqual(result.workSets,[workSet]);
 assert.deepEqual(result.nodes,[tree,workSet,isolated]);
 assert.deepEqual(experimentConnections(source,workSet.id).nodes,[tree,workSet]);
 assert.deepEqual(experimentConnections(source,isolated.id).nodes,[isolated]);
});

import {withEventStories,ledgerWorkId} from '../src/lib/ledger-graph.mjs';
import {activities,eventId} from '../src/lib/storming-activities.mjs';

function submission(workspace,document,recorded=true){
 const work=activities[0].id;
 return {doc_type:'experiment',title:'River',status:'submitted',submitted_by:7,
  revision:{document_id:document,revision_id:'revision-'+document},
  meta:{experiment_id:'raft-story-enter-'+workspace+'-'+work,
   ...(recorded?{event_id:eventId,source_workspace_id:workspace,work_set_id:work}:{})}};
}

test('a standalone event publication shows its full path from all three focus points',()=>{
 const doc=submission('first','river');
 const source={nodes:[{id:'river',title:'River',node_type:'experiment',revision_id:'r'}],
  edges:[],references:[],feedback_counts:{river:3}};
 const linked=withEventStories(source,[doc]);
 const work=ledgerWorkId('first',activities[0].id);
 for(const focus of ['','event:'+eventId,work,'river']){
  const view=experimentConnections(linked,focus);
  assert.deepEqual(view.links.map(l=>[l.source,l.target]),[['event:'+eventId,work],[work,'river']]);
  assert.equal(view.stories[0].feedbackCount,3);
  assert.equal(view.events.length,1);
  assert.equal(view.nodes.length,3);
 }
 assert.equal(source.nodes.length,1);
 assert.equal(source.edges.length,0);
});

test('legacy and repeat submissions reuse their own Work Sets and share one Event',()=>{
 const docs=[submission('first','one',false),submission('repeat','two')];
 const works=['first','repeat'].map(id=>({id:ledgerWorkId(id,activities[0].id),
  node_type:'work_set',revision_id:'r',title:'A place you love'}));
 const source={nodes:[...works,...docs.map(d=>({id:d.revision.document_id,node_type:'experiment',revision_id:'r'}))],
  edges:[],references:[]};
 const linked=withEventStories(source,docs);
 const all=experimentConnections(linked,'event:'+eventId);
 assert.equal(all.nodes.length,5);
 assert.equal(all.links.length,4);
 assert.equal(all.events.length,1);
 assert.equal(all.workSets.length,2);
 assert.deepEqual(experimentConnections(linked,'one').links.at(-1),
  {source:works[0].id,target:'one',relation:'produced_story_inferred'});
 assert.deepEqual(experimentConnections(linked,'two').nodes.map(n=>n.id).sort(),
  [works[1].id,'two','event:'+eventId].sort());
 const wrongOwner={doc_type:'enter_workspace',submitted_by:9,revision:{document_id:'first'}};
 docs[1].meta.work_set_id='wrong';
 assert.equal(withEventStories(source,[...docs,wrongOwner]).edges.length,0);
});
