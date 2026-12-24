import test from 'node:test';
import assert from 'node:assert/strict';
import {activity,eventTree,publicStory,shortLink} from '../src/routes/spot/event.mjs';
import {draftStoryLocations} from '../src/lib/experiment-map.mjs';
import {storyText} from '../src/lib/markdown.mjs';
import {readFileSync} from 'node:fs';

test('the event shares one prompt, with independent personal stories',()=>{
 const tree=eventTree('Bank','A **quiet** & green place',null,'2026-12-23');
 assert.equal(tree.entries[0].interest,activity);
 assert.equal(storyText(tree.commits[0].storyMarkdown),'A **quiet** & green place');
 assert.throws(()=>publicStory(tree.commits[0],'key'));
 assert.equal(eventTree('Trail','Another place',null,'2026-12-23').commits[0].storyTitle,'Trail');
 assert.match(readFileSync('static/spot-qr.svg','utf8'),new RegExp(new URL(shortLink).host+'/spot/'));
});

test('map submissions include only rounded public coordinates, without the private Work Set',()=>{
 const tree=eventTree('River','Herons',{latitude:48.42315,longitude:-122.33287},'2026-12-23');
 const doc={doc_type:'enter_workspace',submitted_by:7,details:JSON.stringify(tree),revision:{document_id:'test'}};
 const [story]=draftStoryLocations([doc],7);
 assert.equal(story.entry.href,'/spot/');
 assert.deepEqual(draftStoryLocations([doc],8),[]);
 const copy=publicStory(tree.commits[0],story.publicationKey);
 assert.equal(copy.meta.latitude,48.42);
 assert.equal(copy.meta.longitude,-122.33);
 assert.equal(copy.meta.location_precision,'area');
 assert.equal(copy.meta.experiment_id,'raft-story-enter-test-storming-the-sound');
 assert.ok(!('details' in copy));
 assert.ok(!('status' in copy));
});
