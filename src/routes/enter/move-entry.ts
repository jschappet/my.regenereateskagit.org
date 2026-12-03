import { getBranch } from './entry-status';
import type { Entry } from './sample-tree';

export function moveDestinations(visibleEntries: Entry[], entryId: number) {
 const entry = visibleEntries.find(item => item.id === entryId);
 if (!entry) return [];
 const branch = new Set(getBranch(visibleEntries, entryId).map(item => item.id));
 const byId = new Map(visibleEntries.map(item => [item.id, item]));
 const destinations: { id: number | null; label: string }[] = [];
 if (entry.parentId !== null) destinations.push({ id: null, label: 'Top level' });

 for (const item of visibleEntries) {
  if (branch.has(item.id) || item.id === entry.parentId) continue;
  const path = [];
  let ancestor: Entry | undefined = item;
  while (ancestor) {
   path.push(ancestor.interest.trim() || 'Untitled Enter');
   ancestor = ancestor.parentId === null ? undefined : byId.get(ancestor.parentId);
  }
  destinations.push({ id: item.id, label: path.reverse().join(' › ') });
 }
 return destinations;
}
