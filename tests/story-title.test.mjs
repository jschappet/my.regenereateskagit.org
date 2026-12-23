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

import {storyStart, assembleStory, storyQuestions} from '../src/lib/story-title.mjs';

test('seven editable starters resume with intentional deletions intact', () => {
 const guide = storyStart({});
 assert.equal(storyQuestions.length, 7);
 assert.equal(guide.step, 0);
 assert.equal(guide.answers[0], 'I’m hoping to...');
 assert.equal(guide.answers[1], 'Who:\nWhat:\nWhen:\nWhere:');
 assert.equal(assembleStory(guide.answers), '');
 guide.answers[0] = '';
 guide.answers[1] = 'Who: Sam\nWhat:\nWhen:\nWhere: The garden';
 guide.step = 2;
 assert.deepEqual(storyStart({storyGuide:guide}), guide);
 assert.equal(assembleStory(guide.answers), '## The basics\n\nWho: Sam\nWhere: The garden');
 guide.answers[6] = 'The part I keep telling people is how quickly it grew.';
 assert.match(assembleStory(guide.answers), /## The part I keep retelling\n\nThe part I keep telling people is how quickly it grew\.$/);
});

test('four-question progress keeps answers under matching prompts', () => {
 const {step, answers} = storyStart({storyGuide:{step:3, answers:['Garden','Plant trees','First leaf','More shade']}});
 assert.equal(step, 2);
 assert.deepEqual([answers[0],answers[1],answers[3],answers[5]], ['Plant trees','Garden','First leaf','More shade']);
});

test('completed guides and existing stories bypass questions', () => {
 for (const commit of [{storyGuide:null}, {storyTitle:'Title'}, {storyMarkdown:'# Old title'}, {storyMarkdown:'Edits',storyGuide:{step:1}}])
  assert.equal(storyStart(commit), null);
});
