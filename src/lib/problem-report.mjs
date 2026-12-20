export function reportPage(href) {
 const {origin, pathname} = new URL(href);
 return origin + pathname;
}

export function problemReport(page, summary, steps, expected) {
 const title = summary.trim();
 const body = [
  'Page: ' + reportPage(page),
  'What happened\n' + title,
  steps.trim() && 'Steps to reproduce\n' + steps.trim(),
  expected.trim() && 'Expected result\n' + expected.trim()
 ].filter(Boolean).join('\n\n');
 const github = new URL('https://github.com/jschappet/my.regenereateskagit.org/issues/new');
 github.searchParams.set('title', title);
 github.searchParams.set('body', body);
 return {
  body,
  github: github.href,
  email: 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body)
 };
}

// Stop all tracks even if playback, decoding or PNG encoding fails.
export async function capturePage(devices, video, canvas) {
 const stream = await devices.getDisplayMedia({video:{displaySurface:'browser'},audio:false,preferCurrentTab:true});
 try {
  video.srcObject = stream;
  video.muted = true;
  await video.play();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  return await new Promise((resolve,reject) => canvas.toBlob(
   blob => blob ? resolve(blob) : reject(new Error('Capture failed')), 'image/png'
  ));
 } finally {
  stream.getTracks().forEach(track => track.stop());
  video.srcObject = null;
 }
}
