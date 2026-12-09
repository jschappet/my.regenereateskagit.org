import { markdownImages } from '$lib/markdown.mjs';
import type { EnterPhoto, Entry } from '../sample-tree';
import type { CommitResult } from '../workspaces';
import { displayPhotoUrl } from '../photo-url';
import { taskBody } from '../task/tasks';

export const storyPrompts = [
 'What drew you to this work, and what did you hope would happen?',
 'What moment would help someone picture what it was like to be there? What did you see, hear, or notice?',
 'What surprised you or changed your plans? How did you respond?',
 'What changed for the people or place involved? What did you observe that showed you the difference?',
 'What question are you left with, or what would you try next?'
];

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
