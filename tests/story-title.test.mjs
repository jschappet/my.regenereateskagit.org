import test from 'node:test';
import assert from 'node:assert/strict';
import {hasStoryDraft,storyFields,storyReady} from '../src/lib/story-title.mjs';

test('recording needs both a nonblank title and story text',()=>{
 for (const title of ['', '   ', '\t\n']) assert.equal(storyReady(title,'A story'),false);
 assert.equal(storyReady('My story','  '),false);
 assert.equal(storyReady('My story','We planted trees.'),true);
 assert.equal(hasStoryDraft({storyTitle:'My story'}),true);
 assert.equal(hasStoryDraft({name:'Work Set'}),false);
});

test('existing stories keep the heading as title without duplicating it in the body',()=>{
 assert.deepEqual(storyFields({storyMarkdown:'# First frost\r\n\r\nMy garden'}),{title:'First frost',body:'My garden'});
 assert.deepEqual(storyFields({name:'Work Set',storyMarkdown:'Text\n# Section'}),{title:'',body:'Text\n# Section'});
 assert.deepEqual(storyFields({storyTitle:'',storyMarkdown:'# Section'}),{title:'',body:'# Section'});
 assert.deepEqual(storyFields({storyTitle:'New title',storyMarkdown:'My garden'}),{title:'New title',body:'My garden'});
});
