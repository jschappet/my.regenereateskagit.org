import type { StoryPrecision } from '$lib/story-location.mjs';
import type { EnterLocation } from '$lib/enter-location.mjs';
import type { Draft } from '$lib/types';
import { api, loadDocument, saveDocument } from '$lib/workspace';
import { applyCommitStatuses, normalizeStatuses, reopenIncompleteParents, workSetStatuses } from './entry-status';
import type { Entry, EnterPhoto } from './sample-tree';

export const workspaceType = 'enter_workspace';

export type WorkTiming = {
 startDate: string;
 endDate: string;
 estimatedMinutes: number | null;
};

export type CommitResult = {
 entryId: number;
 status: '' | 'done' | 'postponed';
 notes: string;
 actualMinutes: number | null;
 completedOn: string;
 beforePhoto: string;
 afterPhoto: string;
 excludedDescendants?: number[];
};

export type WorkCommit = {
 eventId?: string;
 status?: 'In Progress' | 'Completed';
 id: string;
 startingEnterId: number;
 name?: string;
 timing: WorkTiming;
 results: CommitResult[];
 createdAt?: string;
 savedAt: string;
 storyUploads?: EnterPhoto[];
 storyGuide?: {step: number; answers: string[]; photos?: Record<number, EnterPhoto[]>} | null;
 storyTitle?: string;
 storyMarkdown?: string;
 storyLocation?: EnterLocation;
 storyPrecision?: StoryPrecision;
 storyTags?: string[];
};

export type WorkspaceTree = {
 version: 1;
 entries: Entry[];
 trashedIds: number[];
 photos?: string[];
 commits?: WorkCommit[];
 workSetStatuses?: true;
};

export function workSetName(commit: WorkCommit, startingEnterName?: string) {
 return commit.name?.trim() || startingEnterName?.trim() || 'Untitled work set';
}

export {hasStoryDraft} from '$lib/story-title.mjs';

export function workspaceUrl(id: string) {
 return `/enter/?workspace=${encodeURIComponent(id)}`;
}

export function workSetUrl(workspaceId: string, commitId?: string) {
 return commitId ? `/enter/commit/?${new URLSearchParams({workspace: workspaceId, commit: commitId})}` : undefined;
}

export async function listWorkspaces() {
 const result = await api.call<{drafts: Draft[]}>('content_list', {mine: true, docType: workspaceType});
 return (result?.drafts ?? []).filter(draft => draft.doc_type === workspaceType)
  .sort((a, b) => b.revision.saved_at.localeCompare(a.revision.saved_at));
}

export async function openWorkspace(id: string) {
 const draft = await loadDocument(id);
 return { draft, tree: readWorkspaceTree(draft) };
}

export function readWorkspaceTree(draft: Draft): WorkspaceTree {
 if (draft.doc_type !== workspaceType || !draft.details) throw new Error('Idea Tree not found.');
 const tree: WorkspaceTree = JSON.parse(draft.details);
 if (tree.version !== 1 || !Array.isArray(tree.entries) || !Array.isArray(tree.trashedIds)) {
  throw new Error('This Idea Tree could not be opened.');
 }
 const entries = normalizeStatuses(tree.entries, tree.commits, !tree.workSetStatuses);
 return reconcileWorkspace({...tree,entries});
}

function reconcileWorkspace(tree: WorkspaceTree): WorkspaceTree {
 const entries = reconcileCompletion(tree.entries,tree.trashedIds,undefined,tree.commits);
 const commits = tree.commits && workSetStatuses(getVisibleEntries(entries,new Set(tree.trashedIds)),tree.commits);
 return {...tree,workSetStatuses:true,entries,commits};
}

export function ideaTreePhotos(draft: Draft): string[] {
 try {
  const photos: unknown = JSON.parse(draft.details ?? '{}')?.photos;
  return Array.isArray(photos) ? photos.filter((value): value is string => typeof value === 'string' && !!value.trim()) : [];
 } catch {
  return [];
 }
}

export function initialCommitResult(entryId: number): CommitResult {
 return { entryId, status: '', notes: '', actualMinutes: null, completedOn: '', beforePhoto: '', afterPhoto: '' };
}

export function withWorkCommit(tree: WorkspaceTree, commit: WorkCommit): WorkspaceTree {
 const previous = tree.commits ?? [];
 const index = previous.findIndex(item => item.id === commit.id);
 commit = { ...commit, createdAt: previous[index]?.createdAt || previous[index]?.savedAt || commit.createdAt || commit.savedAt };
 const commits = index < 0 ? [...previous, commit] : previous.map(item => item.id === commit.id ? commit : item);
 const entries = applyCommitStatuses(tree.entries, commit, previous[index], index < 0 ? [] : previous.slice(index + 1));
 return { ...tree, commits, entries: reconcileCompletion(entries, tree.trashedIds, undefined, commits) };
}

export function saveWorkspace(title: string, tree: WorkspaceTree, current: Draft | null, id: string) {
 return saveDocument({
  doc_type: workspaceType, title, details: JSON.stringify(reconcileWorkspace(tree)),
  body_md: current?.body_md ?? '', meta: current?.meta ?? {}
 }, current, id);
}

export function reconcileCompletion(entries: Entry[], trashedIds: number[], newParentId?: number | null, commits?: WorkCommit[]) {
 return reopenIncompleteParents(entries, getVisibleEntries(entries, new Set(trashedIds)), newParentId, commits);
}

export function getVisibleEntries(entries: Entry[], trashed: Set<number>) {
 const byId = new Map(entries.map(entry => [entry.id, entry]));
 return entries.filter(entry => {
  const visited = new Set<number>();
  let current: Entry | undefined = entry;
  while (current) {
   if (trashed.has(current.id) || visited.has(current.id)) return false;
   if (current.parentId === null) return true;
   visited.add(current.id);
   current = byId.get(current.parentId);
  }
  return false;
 });
}
