import assert from 'node:assert/strict';
import test from 'node:test';
import {CountyAddressSelection,resolveNearbyStoryCrossings,resolveStoryReviewLocation} from '../src/lib/story-review-location.mjs';

const request = {kind:'address',address:'1800 Continental Place',city:'Mount Vernon',state:'WA',precision:'exact'};
const match = {attributes:{GeneralAddress:'1800 Continental Pl',Latitude:48.42,Longitude:-122.33}};

test('county review explains the difference between an unmatched city and unmatched street', async t => {
 const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({features:[]}));
 await assert.rejects(resolveStoryReviewLocation(request), /Check the house number and postal city/);
 fetch.mock.mockImplementation(async () => Response.json({features:[match]}));
 await assert.rejects(resolveStoryReviewLocation({...request,address:'1800 Other Street'}), error=>{
  assert.ok(error instanceof CountyAddressSelection);
  assert.match(error.message,/the street differs/);
  assert.deepEqual(error.matches,[
   {label:'1800 Continental Pl, Mount Vernon, WA',latitude:48.42,longitude:-122.33}
  ]);
  return true;
 });
 assert.deepEqual(await resolveStoryReviewLocation(request), [
  {label:'1800 Continental Pl, Mount Vernon, WA',latitude:48.42,longitude:-122.33}
 ]);
});

test('provider errors and missing coordinates get distinct messages', async t => {
 const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({error:{code:400}}));
 await assert.rejects(resolveStoryReviewLocation(request), /rejected the address query \(code 400\)/);
 fetch.mock.mockImplementation(async () => Response.json({features:[{attributes:{GeneralAddress:'1800 Continental Pl'}}]}));
 await assert.rejects(resolveStoryReviewLocation(request), /matched the street address but returned no usable coordinates/);
});

test('road lookup identifies an unmatched cross street', async t => {
 t.mock.method(globalThis, 'fetch', async () => Response.json({
  features:[{attributes:{FULLNAME:'Continental Pl',ROADLEVEL:0},geometry:{paths:[[[-122.33,48.42]]]}}]
 }));
 await assert.rejects(resolveStoryReviewLocation({kind:'intersection',street:'Continental Place',crossStreet:'Other Road'}),
  /did not match Other Road/);
});

test('ambiguous nearby lookup returns private address points for a reviewer to choose',async t=>{
 const another={attributes:{...match.attributes,Latitude:48.427,Longitude:-122.335}};
 const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({features:[match,another]}));
 let matches;
 await assert.rejects(resolveStoryReviewLocation({...request,precision:'nearby'}),error=>{
  assert.ok(error instanceof CountyAddressSelection);
  matches=error.matches;
  assert.equal(matches.length,2);
  return true;
 });
 fetch.mock.mockImplementation(async url=>{
  assert.match(String(url),/MapServer\/29\/query/);
  const crossing=[-122.335,48.431];
  return Response.json({features:['Main St','Second Ave'].map(FULLNAME=>({
   attributes:{FULLNAME,ROADLEVEL:0},geometry:{paths:[[crossing]]}
  }))});
 });
 assert.deepEqual(await resolveNearbyStoryCrossings(matches[1]),[
  {label:'Main St & Second Ave',latitude:48.431,longitude:-122.335}
 ]);
});
