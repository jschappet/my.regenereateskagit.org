import { api } from '$lib/workspace';

export const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];

export async function uploadEnterPhoto(file: File): Promise<string> {
 if (!photoTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
  throw new Error('Choose a JPG, PNG, or WebP photo up to 5 MB.');
 }
 const form = new FormData();
 form.append('file', file);
 const result = await api.call<{ url: string }>('upload', {}, form);
 if (!result?.url) throw new Error('The photo could not be uploaded.');
 return result.url;
}
