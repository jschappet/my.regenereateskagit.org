import test from 'node:test';
import assert from 'node:assert/strict';
import {photoFormat,photoLimit,photoTypes} from '../src/lib/photo-input.mjs';

test('iPhone HEIC and HEIF inputs work without a reliable browser MIME type',async()=>{
 for(const type of ['image/heic','image/heif'])assert.ok(photoTypes.includes(type));
 for(const brand of ['heic','heix','mif1']){
  const photo=new Blob(['\0\0\0\x18ftyp'+brand]);
  assert.equal(await photoFormat(photo),'heic');
 }
});

test('JPEG bytes from the iPhone picker take precedence over HEIC labels',async()=>{
 const file=new Blob([Uint8Array.of(255,216,255),new Uint8Array(6*1024*1024)],{type:'image/heic'});
 assert.equal(await photoFormat(file),'jpeg');
});

test('PNG and WebP are accepted while empty, oversized and non-photo files are blocked',async()=>{
 assert.equal(await photoFormat(new Blob([Uint8Array.of(137,80,78,71,13,10,26,10)])),'png');
 assert.equal(await photoFormat(new Blob(['RIFF1234WEBP'])),'webp');
 await assert.rejects(photoFormat(new Blob()),/25 MB/);
 await assert.rejects(photoFormat({size:photoLimit+1}),/25 MB/);
 await assert.rejects(photoFormat(new Blob(['not an image'],{type:'image/jpeg'})),/supported photo/);
});
