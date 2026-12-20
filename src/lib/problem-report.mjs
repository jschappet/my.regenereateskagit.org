export const supportEmail = 'skagit@regeneratecascadia.org';

export function canSubmitIssue(profile, publicPage) {
 return !publicPage && profile?.authenticated === true && !profile.preview;
}

export function publicReportEmail(href) {
 return 'mailto:' + supportEmail + '?subject=Website%20issue&body=' + encodeURIComponent('Page: ' + reportPage(href) + '\n\nWhat happened?\n');
}

export async function screenshotData(blob) {
 const bitmap = await createImageBitmap(blob);
 try {
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  if (!data || data.length > 2796200) throw new Error('Image too large');
  return data;
 } finally { bitmap.close(); }
}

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
 return {
  body,
  payload: {page:new URL(page).pathname, summary:title, steps:steps.trim(), expected:expected.trim()},
  email: 'mailto:' + supportEmail + '?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body)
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
