import test from 'node:test';
import assert from 'node:assert/strict';
import {activities,activityUrl,workspaceKey} from '../src/lib/storming-activities.mjs';
import {eventTree,publicStory,shortLink} from '../src/routes/spot/event.mjs';
import {draftStoryLocations} from '../src/lib/experiment-map.mjs';
import {storyText} from '../src/lib/markdown.mjs';
import {readFileSync} from 'node:fs';

test('the original event prompt is available, with independent personal stories',()=>{
 const tree=eventTree('Bank','A **quiet** & green place',null,'2026-12-23');
 assert.equal(tree.entries[0].interest,activities[0].title);
 assert.equal(storyText(tree.commits[0].storyMarkdown),'A **quiet** & green place');
 assert.throws(()=>publicStory(tree.commits[0],'key'));
 assert.equal(eventTree('Trail','Another place',null,'2026-12-23').commits[0].storyTitle,'Trail');
 assert.equal(shortLink,'https://my.regenerateskagit.org/');
 // The original printed QR still targets the compatibility route.
 assert.match(readFileSync('static/spot-qr.svg','utf8'),new RegExp(new URL(shortLink).host+'/spot/'));
});

test('map submissions include only rounded public coordinates, without the private Work Set',()=>{
 const tree=eventTree('River','Herons',{latitude:48.42315,longitude:-122.33287},'2026-12-23');
 const doc={doc_type:'enter_workspace',submitted_by:7,details:JSON.stringify(tree),revision:{document_id:'test'}};
 const [story]=draftStoryLocations([doc],7);
 assert.equal(story.entry.href,'/?activity=spot');
 assert.deepEqual(draftStoryLocations([doc],8),[]);
 const copy=publicStory(tree.commits[0],story.publicationKey);
 assert.equal(copy.meta.latitude,48.42);
 assert.equal(copy.meta.longitude,-122.33);
 assert.equal(copy.meta.location_precision,'area');
 assert.equal(copy.meta.experiment_id,'raft-story-enter-test-storming-the-sound');
 assert.ok(!('details' in copy));
 assert.ok(!('status' in copy));
});

test('each adventure has an independent draft, review copy and return link',()=>{
 assert.equal(activities.length,3);
 assert.equal(workspaceKey(activities[0],7),'storming-the-sound:spot:7');
 const keys=new Set();
 const copies=new Set();
 for(const item of activities){
  const key=workspaceKey(item,7);
  keys.add(key);
  assert.notEqual(key,workspaceKey(item,8));
  const tree=eventTree('Skagit','A story',{latitude:48.42,longitude:-122.33},'2026-12-25',item);
  assert.equal(tree.commits[0].name,item.title);
  const doc={doc_type:'enter_workspace',submitted_by:7,details:JSON.stringify(tree),revision:{document_id:key}};
  const [location]=draftStoryLocations([doc],7);
  assert.equal(location.entry.href,activityUrl(item));
  copies.add(publicStory(tree.commits[0],location.publicationKey).meta.experiment_id);
 }
 assert.equal(keys.size,3);
 assert.equal(copies.size,3);
});

import {sheetId,sheetKey} from '../src/lib/paper-story.mjs';
test('printed sheet IDs survive manual entry and keep uploads scoped to the writer',()=>{
 assert.equal(sheetId('se2fy ap3qm'),'SE2FY-AP3QM');
 assert.equal(sheetId('SE2FY-AP3QN'),'');
 assert.equal(sheetId(null),'');
 assert.throws(()=>sheetKey('invalid',7));
 assert.notEqual(sheetKey('SE2FY-AP3QM',7),sheetKey('SE2FY-AP3QM',8));
 assert.notEqual(sheetKey('SE2FY-AP3QM',7),sheetKey('2S4CN-TGQJH',7));
});

test('optional review tags accompany the Skagit story tag without requiring extra data',()=>{
 const point={latitude:48.42,longitude:-122.33};
 for(const tags of [[],['herons','river']]){
  const [commit]=eventTree('Bank','Spring',point,'2026-12-26',activities[0],tags).commits;
  assert.deepEqual(commit.storyTags,['skagit-story',...tags]);
  assert.deepEqual(JSON.parse(publicStory(commit,'key').tags),commit.storyTags);
 }
});

import {activityHistory} from '../src/lib/storming-activities.mjs';
test('repeat stories preserve original links and count only the signed-in user’s submissions',()=>{
 const id='52c12800-8162-4d00-a814-bb5c62112704';
 const item=activities[0];
 const tree=eventTree('River','Birds',{latitude:48.42,longitude:-122.33},'2026-12-26',item);
 const make=id=>({doc_type:'enter_workspace',submitted_by:7,details:JSON.stringify(tree),revision:{document_id:id}});
 const first=make('first'),repeat=make(id);
 const copy={doc_type:'experiment',submitted_by:7,status:'submitted',meta:{experiment_id:'raft-story-enter-first-'+item.id}};
 const docs=[first,repeat,copy];
 const history=activityHistory(docs,7);
 assert.deepEqual(history.map(s=>s.submitted),[true,false]);
 assert.equal(history[0].href,'/?activity=spot');
 assert.equal(history[1].href,'/?activity=spot&story='+id);
 assert.equal(draftStoryLocations([repeat],7)[0].entry.href,history[1].href);
 assert.deepEqual(activityHistory(docs,8),[]);
 assert.deepEqual(activityHistory(docs,null),[]);
});

test('all three activities publish photos and tags with an approximate location',()=>{
 for(const item of activities){
  const photo='![Skagit](<https://example.org/river.jpg>)';
  const [commit]=eventTree('River','Sunset',{latitude:48.423,longitude:-122.331},
   '2026-12-28',item,['river'],[photo]).commits;
  const copy=publicStory(commit,'raft-story-enter-test-'+item.id);
  assert.equal(copy.meta.story_markdown,'Sunset\n\n'+photo);
  assert.deepEqual(JSON.parse(copy.tags),['skagit-story','river']);
  assert.equal(copy.meta.latitude,48.42);
  assert.equal(copy.meta.longitude,-122.33);
  assert.equal(copy.meta.location_precision,'area');
 }
});

import {attentionAnswers} from '../src/lib/attention-story.mjs';

test('attention drafts keep one response, including literal heading text, separate from photos',()=>{
 const response='Cans by the creek.\n\n## Still curious';
 const photo='![Creek](<https://example.org/creek.jpg>)';
 const [commit]=eventTree('Creek',response,{latitude:48.42,longitude:-122.33},
  '2026-12-28',activities[1],['water'],[photo]).commits;
 const {story_markdown}=publicStory(commit,'raft-story-enter-test-'+activities[1].id).meta;
 assert.deepEqual(attentionAnswers(story_markdown),[response,'','']);
 assert.ok(story_markdown.endsWith(photo));
});

test('older attention drafts retain all responses in order',()=>{
 const old='## What have you noticed?\n\nLitter\n\n## Why it matters\n\nWildlife\n\n## Still curious\n\nWho can help?';
 assert.deepEqual(attentionAnswers(old),['Litter','Wildlife','Who can help?']);
});

import {eventId,eventReport} from '../src/lib/storming-activities.mjs';

test('event report distinguishes recorded, inferred and conflicting links without using bylines',()=>{
 const docs=activities.map((item,i)=>{
  const workspace='52c12800-8162-4d00-a814-bb5c6211270'+i;
  const [commit]=eventTree('River','Birds',null,'2026-12-30',item).commits;
  assert.equal(commit.eventId,eventId);
  return {doc_type:'experiment',title:'River',submitted_by:i+1,submitter_username:'member'+i,author:'Anonymous',body_md:'Story '+i,
   revision:{document_id:'story-'+i},status:['submitted','approved','rejected'][i],
   meta:{experiment_id:'raft-story-enter-'+workspace+'-'+item.id,
    event_id:eventId,source_workspace_id:workspace,work_set_id:item.id}};
 });
 docs[1].meta={experiment_id:docs[1].meta.experiment_id};
 docs[2].meta.work_set_id=activities[0].id;
 const rows=eventReport([...docs,{...docs[0],status:'draft'},{...docs[0],meta:{experiment_id:'ordinary'}}]);
 assert.deepEqual(rows.map(row=>row.source),['Recorded','Inferred','Check links']);
 assert.deepEqual(rows.map(row=>row.user),[1,2,3]);
 assert.deepEqual(rows.map(row=>row.username),['member0','member1','member2']);
 assert.equal(rows[0].author,'Anonymous');
 assert.equal(rows[1].markdown,'Story 1');
 const [named]=eventReport([{...docs[0],author:'Jamie',meta:{...docs[0].meta,story_markdown:'Full story'}}]);
 assert.equal(named.author,'Jamie');
 assert.equal(named.markdown,'Full story');
 assert.deepEqual(rows.map(row=>row.work),activities.map(item=>item.id));
 assert.ok(rows.every(row=>!row.duplicate));
 assert.ok(eventReport([docs[0],{...docs[0],revision:{document_id:'other'}}]).every(row=>row.duplicate));
});

test('duplicate legacy drafts cannot mask a submitted event story in either order',()=>{
 const tree=eventTree('River','Birds',null,'2026-12-30');
 const workspace={doc_type:'enter_workspace',submitted_by:7,details:JSON.stringify(tree),revision:{document_id:'first'}};
 const copy={doc_type:'experiment',submitted_by:7,status:'submitted',meta:{experiment_id:'raft-story-enter-first-'+activities[0].id}};
 const docs=[workspace,copy,{...copy,status:'draft'}];
 assert.equal(activityHistory(docs,7)[0].status,'submitted');
 assert.deepEqual(activityHistory(docs,7),activityHistory(docs.reverse(),7));
});
