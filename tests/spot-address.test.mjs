import {test} from 'node:test';
import assert from 'node:assert/strict';
import {locate} from '../src/lib/location/lookup.mjs';

test('park address excludes wrong house numbers and out-of-area matches',async t=>{
 const feature=(housenumber,coordinates)=>({properties:{housenumber,street:'Main Street',city:'Burlington'},geometry:{coordinates}});
 t.mock.method(globalThis,'fetch',async()=>Response.json({features:[
  feature('123',[-122.331,48.478]),feature('123',[-120,47]),feature('124',[-122.33,48.47])
 ]}));
 const results=await locate('123 Main St, Burlington');
 assert.equal(results.length,1);
 assert.equal(results[0].pin.latitude,48.478);
 assert.equal(results[0].label,'123 Main Street, Burlington');
});

test('cross streets look up shared nodes and reject ambiguous intersections',async t=>{
 const elements=[{lat:48.48,lon:-122.33}];
 t.mock.method(globalThis,'fetch',async url=>{
  const query=new URL(url).searchParams.get('data');
  assert.match(query,/main street/);
  assert.match(query,/fairhaven avenue/);
  assert.match(query,/node\(w.a\)\(w.b\)/);
  return Response.json({elements});
 });
 assert.equal((await locate('Main St & Fairhaven Ave, Burlington'))[0].pin.latitude,48.48);
 elements.push({lat:48.52,lon:-122.2});
 assert.deepEqual(await locate('Main St and Fairhaven Ave'),[]);
 assert.deepEqual(await locate('Main St & Main St'),[]);
});
