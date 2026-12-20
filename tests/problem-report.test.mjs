import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capturePage, problemReport} from '../src/lib/problem-report.mjs';

test('GitHub and email drafts include the page and keep credentials and document IDs out', () => {
 const report = problemReport('https://my.regenerateskagit.org/enter/task/?workspace=secret&enter=3#token',
  ' Photo & notes + story ', 'Open task\nChoose a photo', 'Save the photo');
 const issue = new URL(report.github);
 assert.equal(issue.pathname, '/jschappet/my.regenereateskagit.org/issues/new');
 assert.equal(issue.searchParams.get('title'), 'Photo & notes + story');
 assert.equal(issue.searchParams.get('body'), report.body);
 assert.equal(new URL(report.email).searchParams.get('body'), report.body);
 assert.match(report.body, /Page: https:\/\/my.regenerateskagit.org\/enter\/task\//);
 assert.match(report.body, /Open task\nChoose a photo/);
 assert.doesNotMatch(report.body, /secret|workspace|token|enter=3/);
});

test('a short report omits blank prompts', () => {
 const {body} = problemReport('https://example.org/todos/', 'Missing task', ' ', '');
 assert.equal(body,'Page: https://example.org/todos/\n\nWhat happened\nMissing task');
});

for (const failure of [false, true]) {
 test('screen sharing stops after ' + (failure ? 'playback fails' : 'one frame'), async () => {
  let stopped = 0, frames = 0;
  const devices = {getDisplayMedia: async options => {
   assert.equal(options.audio, false);
   return {getTracks: () => [{stop: () => stopped++}]};
  }};
  const video = {videoWidth:640, videoHeight:480, play:async () => {if (failure) throw Error('cancelled');}};
  const canvas = {getContext:() => ({drawImage:() => frames++}), toBlob:cb => cb(new Blob(['frame']))};
  const capture = capturePage(devices, video, canvas);
  if (failure) await assert.rejects(capture, /cancelled/);
  else assert.equal(await (await capture).text(),'frame');
  assert.equal(frames, failure ? 0 : 1);
  assert.equal(stopped, 1);
  assert.equal(video.srcObject, null);
 });
}
