import test from 'node:test';
import assert from 'node:assert/strict';
import {completeWorkSet, visibleProjects, committedTasks, defaultFilters, filteredWork, updateTask} from '../src/routes/todos/commitments.ts';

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
 assert.deepEqual(work.tasks.map(t=>[t.entry.id,t.depth]),[[3,0]]);
 const commits = [commit,{id:'later',startingEnterId:3,results:[{entryId:3,status:'done'}]}];
 const groups = committedTasks(entries,commits);
 assert.deepEqual(groups.map(w=>w.starting.id),[1,3]);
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

test('completion respects committed descendants and reopening preserves photos and story',()=>{
 const complete = {kind:'status',done:true,date:'2026-12-20'};
 assert.throws(()=>change(tree,1,complete),/subtasks/);
 const done = change(tree,3,complete);
 assert.equal(done.commits[0].results[1].completedOn,complete.date);
 assert.throws(()=>change(done,3,{kind:'notes',value:'oops'}),/Reopen/);
 const parent = completeWorkSet(done,done.entries,'creek',complete.date);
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

test('nested task completion is independent and leaves a separate Work Set action',()=>{
 const all = {...tree,commits:[{...commit,results:[1,2,3].map(entryId=>({entryId,status:''}))}]};
 const done = {kind:'status',done:true,date:'2026-12-22'};
 const first = change(all,2,done);
 assert.equal(first.entries[1].status,'Completed');
 assert.equal(first.entries[0],entries[0]);
 assert.equal(first.entries[2],entries[2]);
 assert.throws(()=>completeWorkSet(first,first.entries,'creek',done.date),/not ready/);
 const last = change(first,3,done);
 const [work] = committedTasks(last.entries,last.commits);
 assert.equal(work.ready,true);
 assert.equal(work.finished,false);
 assert.equal(visibleProjects([work],false).length,1);
 const finished = completeWorkSet(last,last.entries,'creek',done.date);
 assert.equal(finished.entries[0].status,'Completed');
 assert.equal(finished.entries[1],last.entries[1]);
 assert.equal(visibleProjects(committedTasks(finished.entries,finished.commits),false).length,0);
 const reopened = change(finished,3,{...done,done:false});
 assert.equal(reopened.entries[1].status,'Completed');
 assert.equal(reopened.entries[0].status,'In Progress');
 assert.equal(committedTasks(reopened.entries,reopened.commits)[0].ready,false);
});

test('a selection without the starting entry finishes without editing the unselected parent',()=>{
 const partial = {...tree,commits:[{...commit,results:[commit.results[1]]}]};
 const done = change(partial,3,{kind:'status',done:true,date:'2026-12-22'});
 const finished = completeWorkSet(done,done.entries,'creek','2026-12-22');
 assert.equal(finished.entries,done.entries);
 assert.equal(committedTasks(finished.entries,finished.commits)[0].finished,true);
 const reopened = change(finished,3,{kind:'status',done:false,date:'2026-12-22'});
 assert.equal(reopened.entries[0],entries[0]);
 assert.equal(reopened.commits[0].completedOn,'');
});
