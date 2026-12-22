import test from 'node:test';
import {reopenIncompleteParents, workSetStatuses} from '../src/routes/enter/entry-status.ts';
import assert from 'node:assert/strict';
import {visibleProjects, committedTasks, defaultFilters, filteredWork, updateTask} from '../src/routes/todos/commitments.ts';

const entries = [
 {id:1,parentId:null,status:'In Progress'},
 {id:2,parentId:1,status:'Active'},
 {id:3,parentId:2,status:'In Progress',metadata:{other:1},photos:[{url:'/a',description:'Before'}]},
 {id:4,parentId:1,status:'Closed'}
];
const commit = {id:'creek',startingEnterId:1,storyTitle:'Creek',storyMarkdown:'A draft',
 results:[1,3,4].map(entryId=>({entryId,status:''}))};
const tree = {entries,commits:[commit]};
const change = (source,id,edit)=>updateTask(source,source.entries,'creek',id,edit);

test('outline skips uncommitted intermediates and closed tasks, with one owner per task',()=>{
 const [work] = committedTasks(entries,[commit]);
 assert.deepEqual(work.tasks.map(t=>[t.entry.id,t.depth]),[[1,0],[3,1]]);
 const commits = [commit,{id:'later',startingEnterId:3,results:[{entryId:3,status:'done'}]}];
 const groups = committedTasks(entries,commits);
 assert.deepEqual(groups.map(w=>w.tasks.map(t=>t.entry.id)),[[1],[3]]);
 assert.throws(()=>change({...tree,commits},3,{kind:'notes',value:'wrong owner'}),/no longer/);
});

test('photos, research and responses stay with their task and preserve the Work Set story',()=>{
 const photo = {url:'/b',description:'After'};
 let saved = change(tree,3,{kind:'photo',photo});
 saved = change(saved,3,{kind:'notes',value:'**Water**'});
 saved = change(saved,3,{kind:'reflection',key:'Actions',value:'  Plant  '});
 assert.deepEqual(saved.entries[2].photos,[...entries[2].photos,photo]);
 assert.equal(saved.entries[2].md_body,'**Water**');
 assert.deepEqual(saved.entries[2].metadata,{other:1,reflections:{Actions:'Plant'}});
 saved = change(saved,3,{kind:'reflection',key:'Actions',value:''});
 assert.deepEqual(saved.entries[2].metadata,{other:1,reflections:{}});
 assert.equal(saved.entries[0],entries[0]);
 assert.equal(entries[2].photos.length,1);
 assert.equal(saved.commits[0],commit);
});

test('completing a nested task leaves its Work Set, children and siblings open after reconciliation',()=>{
 const source = {...tree,entries:[...entries,{id:5,parentId:1,status:'In Progress'}],
  commits:[{...commit,results:[1,2,3,5].map(entryId=>({entryId,status:''}))}]};
 const saved = change(source,2,{kind:'status',done:true,date:'2026-12-22'});
 const restored = reopenIncompleteParents(saved.entries,saved.entries,undefined,saved.commits);
 assert.deepEqual(restored.map(e=>e.status),['In Progress','Completed','In Progress','Closed','In Progress']);
 assert.deepEqual(saved.commits[0].results.map(r=>r.status),['','done','','']);
 assert.deepEqual(saved.commits[0].results[1].excludedDescendants,[3]);
 assert.equal(saved.commits[0].storyMarkdown,commit.storyMarkdown);
});

test('reopening preserves photos and story',()=>{
 const complete = {kind:'status',done:true,date:'2026-12-20'};

 const done = change(tree,3,complete);
 assert.equal(done.commits[0].results[1].completedOn,complete.date);
 assert.throws(()=>change(done,3,{kind:'notes',value:'oops'}),/Reopen/);
 const parent = change(done,1,complete);
 assert.deepEqual(parent.commits[0].results[0].excludedDescendants,[2,4]);
 const reopened = change(parent,3,{...complete,done:false});
 assert.equal(reopened.entries[0].status,'In Progress');
 assert.equal(reopened.commits[0].results[0].status,'');
 assert.equal(reopened.entries[2].status,'In Progress');
 assert.equal(reopened.commits[0].results[1].completedOn,'');
 assert.equal(reopened.commits[0].storyMarkdown,commit.storyMarkdown);
 assert.deepEqual(reopened.entries[2].photos,entries[2].photos);
});

test('project filters combine keyword, tag, location and inclusive dates without changing the outline',()=>{
 const a = {title:'A',keywords:'Native plants',tags:['Flora'],locations:['Skagit'],due:'',created:'2026-12-20'};
 const b = {...a,title:'B',due:'2026-12-21',created:'2026-12-18',locations:['Seattle']};
 const work = [a,b];
 const f = defaultFilters();
 assert.deepEqual(filteredWork(work,f),[b,a]);
 assert.deepEqual(filteredWork(work,{...f,sort:'newest'}),[a,b]);
 assert.deepEqual(filteredWork(work,{...f,to:b.due}),[b]);
 assert.deepEqual(filteredWork(work,{...f,field:'created',from:a.created,to:a.created,query:'PLANT',tag:'Flora',location:'Skagit'}),[a]);
 assert.deepEqual(filteredWork(work,{...f,tag:'Other'}),[]);
 assert.deepEqual(filteredWork(work,{...f,location:'Skagit'}),[a]);
 assert.deepEqual(work,[a,b]);
});

test('hide completed tasks and finished Work Sets without changing progress or losing reopen access',()=>{
 const active = {entry:entries[0],depth:0};
 const done = {entry:{...entries[2],status:'Completed'},depth:1};
 const projects = [{tasks:[active,done]},{tasks:[done]}];
 assert.deepEqual(visibleProjects(projects,false),[{tasks:[active]}]);
 assert.deepEqual(visibleProjects(projects,true),[{tasks:[active,done]},{tasks:[done]}]);
 assert.deepEqual(visibleProjects([projects[1]],false),[]);
});

test('completing a task saves the current research draft in the same revision',()=>{
 const completed = change(tree,3,{kind:'status',done:true,date:'2026-12-22',notes:'**Willows**'});
 assert.equal(completed.entries[2].md_body,'**Willows**');
 assert.equal(completed.entries[2].status,'Completed');
 const reopened = change(completed,3,{kind:'status',done:false,date:'2026-12-22'});
 assert.equal(reopened.entries[2].md_body,'**Willows**');
 assert.equal(reopened.commits[0].storyMarkdown,commit.storyMarkdown);
});

test('the last active task completes only its Work Set and reopening preserves its story',()=>{
 const other = {id:'neighbor',startingEnterId:2,results:[{entryId:2,status:''}]};
 const first = change({...tree,commits:[commit,other]},1,{kind:'status',done:true,date:'2026-12-22'});
 const statuses = state => workSetStatuses(state.entries,state.commits);
 assert.deepEqual(statuses(first).map(c=>c.status),['In Progress','In Progress']);
 const last = change(first,3,{kind:'status',done:true,date:'2026-12-22'});
 const saved = {...last,commits:statuses(last)};
 assert.deepEqual(saved.commits.map(c=>c.status),['Completed','In Progress']);
 const reopened = change(saved,3,{kind:'status',done:false,date:'2026-12-22'});
 assert.equal(statuses(reopened)[0].status,'In Progress');
 assert.equal(statuses(reopened)[0].storyMarkdown,commit.storyMarkdown);
});

test('reassigned and hidden tasks do not block a set, pending ones do',()=>{
 const other = {id:'later',results:[{entryId:3,status:''}]};
 const visible = [{...entries[0],status:'Completed'},{...entries[2],status:'Pending'}];
 assert.equal(workSetStatuses(visible,[commit])[0].status,'In Progress');
 assert.deepEqual(workSetStatuses(visible,[commit,other]).map(c=>c.status),['Completed','In Progress']);
 assert.equal(workSetStatuses([], [commit])[0].status,undefined);
});
