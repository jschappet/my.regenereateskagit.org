import { api } from '$lib/workspace';
import { photoFormat, photoLimit } from '$lib/photo-input.mjs';
export { photoTypes, photoHint } from '$lib/photo-input.mjs';

async function decodeHeic(file: File): Promise<ImageBitmap> {
 try {
  return await createImageBitmap(file);
 } catch {
  // Load the decoder only on browsers without native HEIC support.
  const { heicTo } = await import('heic-to/csp');
  return heicTo({blob:file, type:'bitmap'});
 }
}

async function convertHeic(file: File): Promise<Blob> {
 const image = await decodeHeic(file);
 const canvas = document.createElement('canvas');
 try {
  // Limit the extra canvas allocation on phones with high-resolution cameras.
  const scale = Math.min(1, 4096 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((resolve, reject) =>
   canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('JPEG conversion failed')), 'image/jpeg', .92)
  );
 } finally {
  image.close();
  canvas.width = canvas.height = 0;
 }
}

export async function preparePhoto(file: File): Promise<File> {
 const format = await photoFormat(file);
 const stem = file.name.replace(/\.[^.]+$/, '') || 'photo';
 if (format !== 'heic') {
  if (file.type === 'image/' + format) return file;
  return new File([file], stem + '.' + format, {type:'image/' + format});
 }
 try {
  const jpeg = await convertHeic(file);
  if (!jpeg.size || jpeg.size > photoLimit) throw new Error('Invalid converted size');
  return new File([jpeg], stem + '.jpg', {type:'image/jpeg'});
 } catch {
  throw new Error('This HEIC photo could not be converted. Export it as a JPEG and try again.');
 }
}

export async function uploadEnterPhoto(file: File): Promise<string> {
 const form = new FormData();
 form.append('file', await preparePhoto(file));
 const result = await api.call<{ url: string }>('upload', {}, form);
 if (!result?.url) throw new Error('The photo could not be uploaded.');
 return result.url;
}
