import assert from 'node:assert/strict';
import test from 'node:test';
import {storyLocationRequest} from '../src/lib/story-location.mjs';

test('an address request keeps author-selected precision and drops existing coordinates',()=>{
 const address={kind:'address',address:' 123 Main Street ',city:'Mount Vernon',state:'WA',precision:'street',
  mapPoint:{kind:'map',precision:'pin',latitude:48.42123,longitude:-122.33012}};
 assert.deepEqual(storyLocationRequest(address,'nearby'),{
  kind:'address',address:'123 Main Street',city:'Mount Vernon',state:'WA',precision:'nearby'
 });
});

test('cross streets can be submitted without a pin',()=>{
 const crossing={kind:'intersection',street:'Main Street',crossStreet:'Baker Avenue',city:'Mount Vernon',state:'WA'};
 assert.deepEqual(storyLocationRequest(crossing,'exact'),{...crossing,precision:'exact'});
 assert.equal(storyLocationRequest({...crossing,crossStreet:' main street '},'nearby'),null);
 assert.equal(storyLocationRequest({kind:'map',precision:'pin',latitude:48,longitude:-122},'exact'),null);
});
