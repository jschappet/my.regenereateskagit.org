import type { WorkCommit, WorkspaceTree } from '../workspaces';
import { displayPhotoUrl } from '../photo-url';

function heading(value: string) {
 return value.trim().replace(/\s+/g, ' ').replace(/[\\`*_{}\[\]()#+!<>]/g, '\\$&');
}

function photoImage(label: string, location: string, origin: string) {
 const url = displayPhotoUrl(location, origin);
 return url ? `![${label}](<${url.replace(/</g, '%3C').replace(/>/g, '%3E')}>)` : null;
}

export const storyTemplate = `# [Give your story a title]

What were you hoping to do, and why did it matter to you or to the people involved?

Take us into a moment you remember. Where were you, who was there, and what was happening?

What surprised you or changed your plans? How did you respond?

What changed by the end? What could you see or feel that told you something was different?

What would you carry into the next attempt?
`;

export function commitReference(title: string, tree: WorkspaceTree, commit: WorkCommit, origin: string) {
 const names = new Map(tree.entries.map(entry => [entry.id, entry.interest]));
 const sections = [`### ${heading(title) || 'Work set'}`];

 for (const [status, label] of [
  ['done', 'Done'],
  ['postponed', 'Postponed']
 ] as const) {
  const results = commit.results.filter(result => result.status === status);
  if (!results.length) continue;
  sections.push(`#### ${label}`);
  for (const result of results) {
   sections.push(`##### ${heading(names.get(result.entryId) ?? '') || 'Untitled Enter'}`);
   const details = [
    result.completedOn ? `- Date completed: ${result.completedOn}` : null,
    result.actualMinutes != null ? `- Actual time: ${result.actualMinutes} minutes` : null
   ].filter(Boolean);
   const photos = [
    photoImage('Before photo', result.beforePhoto, origin),
    photoImage('After photo', result.afterPhoto, origin)
   ].filter(Boolean);
   if (details.length) sections.push(details.join('\n'));
   if (result.notes.trim()) sections.push(result.notes.trim());
   sections.push(...photos.filter((photo): photo is string => photo !== null));
  }
 }
 if (sections.length === 1) sections.push('No items marked Done or Postponed.');
 return sections.join('\n\n') + '\n';
}
