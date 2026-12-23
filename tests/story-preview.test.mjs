import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMarkdown} from '../src/lib/markdown.mjs';
import {answerSource, assembleStory, photoStep} from '../src/lib/story-title.mjs';
import {readSections, addSection} from '../src/lib/story-sections.mjs';

test('repeated answers link to the right questions even with skipped pages', () => {
 const sections = readSections(assembleStory(['Same', '', '', 'Same', '', 'More shade']));
 assert.deepEqual(sections.map(s => s.index), [0,3,5]);
 assert.deepEqual(addSection(sections, 1).map(s => s.index), [0,1,3,5]);
 assert.match(renderMarkdown(sections[2].source), /<h2>What’s next<\/h2>/);
});

test('typed heading syntax stays literal and cannot split an answer', () => {
 const text = 'A & B\n\n## Photos\n\n**Friends**';
 const sections = readSections(answerSource(2,text));
 assert.equal(sections.length,1);
 assert.equal(sections[0].text,text);
});

test('photos reopen on page eight, outside answer text', () => {
 const image = '![Garden](<https://example.org/a.jpg>)';
 const sections = readSections(assembleStory(['Plant trees'],{[photoStep]:[image]}));
 assert.equal(sections[1].index,7);
 assert.equal(sections[1].text,'');
 assert.equal(sections[1].photos[0].url,'https://example.org/a.jpg');
 assert.equal(answerSource(photoStep,'',[]),'');
 assert.equal(assembleStory([]),'');
});

test('legacy text and earlier section headings remain available', () => {
 const body = '**Introduction**\n\n## Setting the scene\n\nAt home\n\n## What’s possible now\n\nA garden';
 const sections = readSections(body);
 assert.deepEqual(sections.map(s => s.index),[-1,1,5]);
 assert.equal(sections[0].text,'Introduction');
 assert.equal(sections.map(s => s.source).join('\n\n'),body);
});
