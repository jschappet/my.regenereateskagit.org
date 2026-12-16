import { markdownImages } from '$lib/markdown.mjs';
import type { EnterPhoto, Entry } from '../sample-tree';
import type { CommitResult } from '../workspaces';
import { displayPhotoUrl } from '../photo-url';
import { taskBody } from '../task/tasks';

declare const __STORY_PROMPTS__: string[];
export const storyPrompts = __STORY_PROMPTS__;

export function storyPhotos(entry: Entry, result: CommitResult | undefined, note: string, origin: string) {
 const photos: EnterPhoto[] = [
  ...(entry.photos ?? []),
  { url: result?.beforePhoto ?? '', description: 'Before photo' },
  { url: result?.afterPhoto ?? '', description: 'After photo' },
  ...markdownImages(taskBody(entry)),
  ...markdownImages(entry.notes),
  ...markdownImages(result?.notes ?? ''),
  ...markdownImages(note)
 ];
 const unique = new Map<string, EnterPhoto>();
 for (const photo of photos) {
  const url = displayPhotoUrl(photo.url, origin);
  if (url && !unique.has(url)) unique.set(url, { url, description: photo.description.trim() || 'Work photo' });
 }
 return [...unique.values()];
}

export function photoMarkdown(photo: EnterPhoto) {
 const alt = photo.description.replace(/\s+/g, ' ').replace(/[\\\[\]]/g, '\\$&');
 const url = photo.url.replace(/</g, '%3C').replace(/>/g, '%3E');
 return `![${alt}](<${url}>)`;
}
