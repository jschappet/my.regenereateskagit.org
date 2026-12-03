import type { Entry } from './sample-tree';
import type { WorkCommit } from './workspaces';

export const enterStatuses = ['Active', 'In Progress', 'Closed', 'Completed', 'Pending', 'Shared'] as const;
export type EnterStatus = typeof enterStatuses[number];

export function canDo(entry: Entry | undefined) {
 return !!entry && entry.status !== 'Closed' && entry.status !== 'Completed';
}

export function normalizeStatuses(entries: Entry[], commits: WorkCommit[] = []) {
 const historicalStatuses = new Map<number, EnterStatus>();
 for (const commit of [...commits].sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt))) {
  for (const result of commit.results) {
   if (result.status === 'done') historicalStatuses.set(result.entryId, 'Completed');
   if (result.status === 'postponed') historicalStatuses.set(result.entryId, 'Pending');
  }
 }
 return entries.map(entry => enterStatuses.includes(entry.status) ? entry : {
  ...entry, status: historicalStatuses.get(entry.id) ?? 'Active'
 });
}

export function getBranch(entries: Entry[], rootId: number) {
 const children = new Map<number, number[]>();
 for (const { id, parentId } of entries) {
  if (parentId === null) continue;
  const siblings = children.get(parentId) ?? [];
  siblings.push(id);
  children.set(parentId, siblings);
 }
 const ids = new Set([rootId]);
 for (const id of ids) {
  for (const child of children.get(id) ?? []) ids.add(child);
 }
 return entries.filter(entry => ids.has(entry.id));
}

export function getDoEntries(branch: Entry[]) {
 const byId = new Map(branch.map(entry => [entry.id, entry]));
 return branch.filter(canDo).map(entry => {
  let parentId = entry.parentId;
  while (parentId !== null) {
   const parent = byId.get(parentId);
   if (!parent || canDo(parent)) break;
   parentId = parent.parentId;
  }
  return parentId === entry.parentId ? entry : { ...entry, parentId };
 });
}

export function applyCommitStatuses(entries: Entry[], updated: WorkCommit, previous: WorkCommit) {
 const previousStatuses = new Map(previous.results.map(result => [result.entryId, result.status]));
 const changed = new Map<number, EnterStatus>();
 for (const result of updated.results) {
  if (result.status === previousStatuses.get(result.entryId)) continue;
  if (result.status === 'done') changed.set(result.entryId, 'Completed');
  if (result.status === 'postponed') changed.set(result.entryId, 'Pending');
 }
 return entries.map(entry => {
  const status = changed.get(entry.id);
  return status ? { ...entry, status } : entry;
 });
}
