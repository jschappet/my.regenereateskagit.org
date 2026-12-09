import { canComplete, finishCommittedEnter, finishWorkSet, openCommittedEnters, taskWorkCommit } from '../entry-status';
import { getVisibleEntries, openWorkspace, readWorkspaceTree, saveWorkspace, type WorkCommit, type WorkspaceTree } from '../workspaces';
import type { EnterPhoto, Entry } from '../sample-tree';
import type { Draft } from '$lib/types';

export function taskUrl(workspaceId: string, entryId: number) {
 return `/enter/task/?${new URLSearchParams({workspace: workspaceId, enter: String(entryId)})}`;
}

export function enterName(entry: Entry) {
 return entry.interest.trim() || 'Untitled Enter';
}

export function taskPath(entries: Entry[], entry: Entry) {
 const byId = new Map(entries.map(item => [item.id, item]));
 const path = [];
 let parentId = entry.parentId;
 while (parentId !== null) {
  const parent = byId.get(parentId);
  if (!parent) break;
  path.push(enterName(parent));
  parentId = parent.parentId;
 }
 return path.reverse();
}

export const dateLabel = (value: string) => new Date(value + 'T00:00:00Z')
 .toLocaleDateString(undefined, {dateStyle: 'medium', timeZone: 'UTC'});

export async function loadTask(workspaceId: string, entryId: number) {
 const { draft, tree } = await openWorkspace(workspaceId);
 return taskFromWorkspace(draft, tree, entryId);
}

function taskFromWorkspace(draft: Draft, tree: WorkspaceTree, entryId: number) {
 const entries = getVisibleEntries(tree.entries, new Set(tree.trashedIds));
 const entry = entries.find(item => item.id === entryId);
 if (!entry) throw new Error('This Enter is no longer available.');
 const work = openCommittedEnters(entries, tree.commits).find(item => item.entry.id === entryId);
 return { draft, tree, entries, entry, work };
}

export type Task = Awaited<ReturnType<typeof loadTask>>;

export async function editTask(task: Task, entry: Entry): Promise<Task> {
 if (entry.status === 'Completed' && task.entry.status !== 'Completed' && !canComplete(task.entries, task.entry.id)) {
  throw new Error('Complete all subtasks before marking this Enter Completed.');
 }
 const tree = { ...task.tree, entries: task.tree.entries.map(item => item.id === task.entry.id ? entry : item) };
 const draft = await saveWorkspace(task.draft.title, tree, task.draft, task.draft.revision.document_id);
 return taskFromWorkspace(draft, readWorkspaceTree(draft), entry.id);
}

export async function addTaskPhoto(task: Task, entryId: number, photo: EnterPhoto): Promise<Task> {
 if (!task.entries.some(entry => entry.id === entryId)) throw new Error('This subtask is no longer available.');
 const entries = task.tree.entries.map(entry => entry.id === entryId
  ? { ...entry, photos: [...(entry.photos ?? []), photo] }
  : entry);
 const draft = await saveWorkspace(task.draft.title, { ...task.tree, entries }, task.draft, task.draft.revision.document_id);
 return taskFromWorkspace(draft, readWorkspaceTree(draft), task.entry.id);
}

export function taskBody(entry: Entry) {
 return entry.md_body ?? entry.body_md ?? entry.notes;
}

export function saveTaskStory(task: Task, commitId: string, storyMarkdown: string) {
 return saveTaskTree(task, {
  ...task.tree, commits: task.tree.commits?.map(commit => commit.id === commitId ? { ...commit, storyMarkdown } : commit)
 });
}

export async function completeTask(task: Task, date: string) {
 const updated = finishCommittedEnter(task.tree, task.entries, task.entry.id, date, new Date().toISOString());
 if (!updated) throw new Error('This Enter is no longer open or still has unfinished subtasks.');
 return saveTaskTree(task, updated);
}

async function saveTaskTree(task: Task, tree: WorkspaceTree) {
 const draft: Draft = await saveWorkspace(task.draft.title, tree, task.draft, task.draft.revision.document_id);
 task.draft = draft;
 task.tree = tree;
 return draft;
}

export function storyUrl(workspaceId: string, commitId: string, entryId?: number) {
 const params = new URLSearchParams({ workspace: workspaceId, commit: commitId });
 if (entryId !== undefined) params.set('enter', String(entryId));
 return `/enter/story/?${params}`;
}

export async function prepareTaskStory(task: Task, date: string, postponed?: Set<number>) {
 const existing = taskWorkCommit(task.tree.commits, task.entry.id);
 if (existing && !postponed) return existing.id;

 const savedAt = new Date().toISOString();
 const commit: WorkCommit = existing ?? {
  id: crypto.randomUUID(), startingEnterId: task.entry.id, savedAt,
  results: [], timing: { startDate: '', endDate: '', estimatedMinutes: null }
 };
 const tree = postponed
  ? finishWorkSet(task.tree, task.entries, task.entry.id, postponed, date, savedAt, commit)
  : { ...task.tree, commits: [...(task.tree.commits ?? []), commit] };
 await saveTaskTree(task, tree);
 return commit.id;
}
