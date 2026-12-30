import type { Entry } from './sample-tree';

export const chartLimit = 8;

export function haradaName(entry: Entry) {
 return entry.interest.trim() || 'Untitled Enter';
}

// The diagram is a projection of visible Enters. No titles, IDs or statuses are copied into storage.
export function haradaChildren(entries: Entry[], id: number) {
 return entries.filter(entry => entry.parentId === id);
}

export function haradaSlots(children: Entry[]) {
 const slots: (Entry | null)[] = Array.from({ length: chartLimit }, (_, i) => children[i] ?? null);
 slots.splice(4, 0, null);
 return slots;
}

export function haradaRoot(entries: Entry[], id: number): number | undefined {
 const byId = new Map(entries.map(entry => [entry.id, entry]));
 const visited = new Set<number>();
 let current = byId.get(id);
 while (current && !visited.has(current.id)) {
  visited.add(current.id);
  const parent = current.parentId === null ? undefined : byId.get(current.parentId);
  if (!parent) return current.id;
  current = parent;
 }
 return undefined;
}

export function haradaWorkEntries(entries: Entry[], rootId: number, includedIds: ReadonlySet<number>) {
 const byId = new Map(entries.map(entry => [entry.id, entry]));
 const visible = new Set<number>([rootId]);
 for (const id of includedIds) {
  const path: number[] = [];
  const seen = new Set<number>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
   if (current.id === rootId) {
    path.forEach(item => visible.add(item));
    break;
   }
   seen.add(current.id);
   path.push(current.id);
   current = current.parentId === null ? undefined : byId.get(current.parentId);
  }
 }
 return entries.filter(entry => visible.has(entry.id));
}

export function haradaProgress(entries: Entry[], rootId: number, includedIds?: ReadonlySet<number>) {
 const found = new Set<number>([rootId]);
 for (const id of found) {
  for (const child of haradaChildren(entries, id)) found.add(child.id);
 }
 const descendants = entries.filter(entry => entry.id !== rootId && found.has(entry.id) && (!includedIds || includedIds.has(entry.id)));
 return { total: descendants.length, completed: descendants.filter(entry => entry.status === 'Completed').length };
}
