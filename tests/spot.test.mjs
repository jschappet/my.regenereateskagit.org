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
 assert.match(readFileSync('static/spot-qr.svg','utf8'),new RegExp(new URL(shortLink).host+'/spot/'));
});

test('map submissions include only rounded public coordinates, without the private Work Set',()=>{
 const tree=eventTree('River','Herons',{latitude:48.42315,longitude:-122.33287},'2026-12-23');
 const doc={doc_type:'enter_workspace',submitted_by:7,details:JSON.stringify(tree),revision:{document_id:'test'}};
 const [story]=draftStoryLocations([doc],7);
 assert.equal(story.entry.href,'/spot/?activity=spot');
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

test('optional review tags accompany the event tag without requiring extra data',()=>{
 const point={latitude:48.42,longitude:-122.33};
 for(const tags of [[],['herons','river']]){
  const [commit]=eventTree('Bank','Spring',point,'2026-12-26',activities[0],tags).commits;
  assert.deepEqual(commit.storyTags,['storming-the-sound',...tags]);
  assert.deepEqual(JSON.parse(publicStory(commit,'key').tags),commit.storyTags);
 }
});
