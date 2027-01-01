import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {previewApi} from '../tooling/preview-api.mjs';

test('rejecting a submitted story needs no location and keeps the author copy off the map',async()=>{
 let handler;
 previewApi().configureServer({middlewares:{use(fn){handler=fn;}}});
 async function request(url,body={},expected=200){
  const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]),{url,headers:{},method:'POST'});
  let result;
  const res={setHeader(){},end(value){result=JSON.parse(value);}};
  await handler(req,res);
  assert.equal(res.statusCode,expected);
  return result;
 }
 const story=await request('/api/drafts/create',{doc_type:'experiment',title:'River',body_md:'Birds',
  meta:{journey_version:1,private_story_location:{precision:'area'},latitude:48.4,longitude:-122.3}});
 const reject=id=>'/api/drafts/'+id+'/reject';
 await request(reject(story.id),{},403);
 const submitted=await request('/api/drafts/'+story.id+'/submit');
 await request('/api/auth/login',{username:'guest'});
 await request(reject(submitted.id),{},403);
 await request('/api/auth/login',{username:'jamie'});
 const rejected=await request(reject(submitted.id));
 assert.equal(rejected.status,'rejected');
 assert.equal(rejected.body_md,story.body_md);
 assert.equal(rejected.revision.document_id,story.revision.document_id);
 await request(reject(submitted.id),{},409);
 await request(reject(rejected.id),{},403);
 const map=await request('/api/member/experiment-map');
 assert.ok(!map.some(pin=>pin.id===story.revision.document_id));
});
