import type { Entry } from './sample-tree';
import type { WorkCommit, WorkspaceTree } from './workspaces';

export const enterStatuses = ['Active', 'In Progress', 'Closed', 'Completed', 'Pending', 'Shared'] as const;
export type EnterStatus = typeof enterStatuses[number];

export function canDo(entry: Entry | undefined) {
 return !!entry && entry.status !== 'Closed' && entry.status !== 'Completed';
}

const resultStatuses = { '': 'In Progress', done: 'Completed', postponed: 'Pending' } as const;

function latestWorkResults(commits: WorkCommit[]) {
 const latest = new Map<number, { commit: WorkCommit; status: WorkCommit['results'][number]['status'] }>();
 for (const commit of commits) {
  for (const result of commit.results) {
   latest.set(result.entryId, { commit, status: result.status });
  }
 }
 return latest;
}

// Only current, visible commitments count. A reassigned task belongs to its newest Work Set.
export function workSetStatuses(visible: Entry[], commits: WorkCommit[]): WorkCommit[] {
 const latest = latestWorkResults(commits);
 const completed = new Map<WorkCommit, boolean>();
 for (const entry of visible) {
  const owner = latest.get(entry.id)?.commit;
  if (!owner || entry.status === 'Closed') continue;
  completed.set(owner, completed.get(owner) !== false && entry.status === 'Completed');
 }
 return commits.map(commit => {
  if (!completed.has(commit)) return commit;
  const status = completed.get(commit) ? 'Completed' : 'In Progress';
  return commit.status === status ? commit : {...commit,status};
 });
}

export function currentWorkSets(commits: WorkCommit[] = []) {
 const current = new Map<number, string>();
 for (const [id, work] of latestWorkResults(commits)) {
  if (work.status === '') current.set(id, work.commit.id);
 }
 return current;
}

export function openCommittedEnters(visibleEntries: Entry[], commits: WorkCommit[] = []) {
 const latest = latestWorkResults(commits);
 return visibleEntries.flatMap(entry => {
  const work = latest.get(entry.id);
  if (!work || !canDo(entry)) return [];
  const blockers = incompleteDescendants(visibleEntries, entry.id);
  return work.status !== 'done' || blockers.length ? [{ entry, ...work, blockers }] : [];
 });
}

export function finishCommittedEnter(tree: WorkspaceTree, visible: Entry[], entryId: number, date: string, savedAt: string): WorkspaceTree | undefined {
 const work = openCommittedEnters(visible, tree.commits).find(item => item.entry.id === entryId);
 if (!work || work.blockers.length) return undefined;
 return {
  ...tree,
  entries: tree.entries.map(entry => entry.id === entryId ? { ...entry, status: 'Completed' } : entry),
  commits: tree.commits?.map(commit => commit.id === work.commit.id ? {
   ...commit, createdAt: commit.createdAt || commit.savedAt, savedAt,
   results: commit.results.map(result => result.entryId === entryId ? { ...result, status: 'done', completedOn: date } : result)
  } : commit)
 };
}

export function taskWorkCommit(commits: WorkCommit[] = [], entryId: number) {
 return commits.findLast(commit => commit.startingEnterId === entryId || commit.results.some(result => result.entryId === entryId));
}

export function workCompletionEntries(entries: Entry[], entryId: number, commits: WorkCommit[] = []) {
 const commit = taskWorkCommit(commits, entryId);
 const selected = new Set(commit?.results.map(result => result.entryId));
 const latest = latestWorkResults(commits);
 return getBranch(entries, entryId).filter(entry => canDo(entry) && (
  entry.id === entryId || !selected.size || (selected.has(entry.id) && latest.get(entry.id)?.commit === commit)
 ));
}

export function finishWorkSet(tree: WorkspaceTree, visible: Entry[], entryId: number, postponed: Set<number>, date: string, savedAt: string, commit: WorkCommit): WorkspaceTree {
 const selected = workCompletionEntries(visible, entryId, tree.commits);
 if (!selected.some(entry => entry.id === entryId)) throw new Error('This work is no longer open.');
 const outcomes = new Map(selected.map(entry => [entry.id, entry.id !== entryId && postponed.has(entry.id) ? 'postponed' : 'done'] as const));
 const results = new Map(commit.results.map(result => [result.entryId, result]));
 for (const entry of selected) {
  const status = outcomes.get(entry.id)!;
  const previous = results.get(entry.id);
  const excludedDescendants = status === 'done' ? getBranch(visible, entry.id)
   .filter(child => child.id !== entry.id && child.status !== 'Completed' && outcomes.get(child.id) !== 'done')
   .map(child => child.id) : undefined;
  results.set(entry.id, {
   notes: '', actualMinutes: null, beforePhoto: '', afterPhoto: '', ...previous,
   entryId: entry.id, status, completedOn: status === 'done' ? previous?.completedOn || date : '',
   excludedDescendants
  });
 }
 const updated = { ...commit, createdAt: commit.createdAt || commit.savedAt, savedAt, results: [...results.values()] };
 const commits = tree.commits ?? [];
 return {
  ...tree,
  entries: tree.entries.map(entry => {
   const outcome = outcomes.get(entry.id);
   return outcome ? { ...entry, status: resultStatuses[outcome] } : entry;
  }),
  commits: commits.some(item => item.id === commit.id)
   ? commits.map(item => item.id === commit.id ? updated : item)
   : [...commits, updated]
 };
}

export function normalizeStatuses(entries: Entry[], commits: WorkCommit[] = [], migrateActive = false): Entry[] {
 const historicalStatuses = new Map<number, EnterStatus>();
 for (const commit of [...commits].sort((a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt))) {
  for (const result of commit.results) {
   historicalStatuses.set(result.entryId, resultStatuses[result.status]);
  }
 }
 const current = migrateActive ? currentWorkSets(commits) : undefined;
 return entries.map(entry => {
  if (entry.status === 'Active' && current?.has(entry.id)) return { ...entry, status: 'In Progress' };
  if (enterStatuses.includes(entry.status)) return entry;
  return { ...entry, status: historicalStatuses.get(entry.id) ?? 'Active' };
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

export function incompleteDescendants(entries: Entry[], entryId: number) {
 return getBranch(entries, entryId).filter(entry => entry.id !== entryId && entry.status !== 'Completed');
}

export function canComplete(entries: Entry[], entryId: number) {
 const branch = getBranch(entries, entryId);
 return branch.length > 0 && branch.every(entry => entry.id === entryId || entry.status === 'Completed');
}

export function reopenIncompleteParents(entries: Entry[], visible: Entry[], newParentId?: number | null, commits: WorkCommit[] = []): Entry[] {
 const byId = new Map(visible.map(entry => [entry.id, entry]));
 const incompleteAncestors = new Set<number>();
 const exclusions = new Map<number, Set<number>>();
 for (const commit of commits) {
  for (const result of commit.results) {
   if (result.status === 'done' && result.excludedDescendants?.length) {
    exclusions.set(result.entryId, new Set(result.excludedDescendants));
   } else {
    exclusions.delete(result.entryId);
   }
  }
 }
 for (const entry of visible) {
  if (entry.status === 'Completed' && entry.id !== newParentId) continue;
  let parentId = entry.parentId;
  while (parentId !== null) {
   if (!exclusions.get(parentId)?.has(entry.id)) incompleteAncestors.add(parentId);
   parentId = byId.get(parentId)?.parentId ?? null;
  }
 }
 return entries.map(entry => {
  if (entry.id === newParentId || (entry.status === 'Completed' && incompleteAncestors.has(entry.id))) {
   if (entry.status !== 'Active') return { ...entry, status: 'Active' };
  }
  return entry;
 });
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

export function applyCommitStatuses(entries: Entry[], updated: WorkCommit, previous: WorkCommit | undefined, laterCommits: WorkCommit[] = []) {
 const previousStatuses = new Map(previous?.results.map(result => [result.entryId, result.status]));
 const supersededIds = new Set(laterCommits.flatMap(commit => commit.results.map(result => result.entryId)));
 const changed = new Map<number, EnterStatus>();
 for (const result of updated.results) {
  if (supersededIds.has(result.entryId) || result.status === previousStatuses.get(result.entryId)) continue;
  changed.set(result.entryId, resultStatuses[result.status]);
 }
 return entries.map(entry => {
  const status = changed.get(entry.id);
  return status ? { ...entry, status } : entry;
 });
}
