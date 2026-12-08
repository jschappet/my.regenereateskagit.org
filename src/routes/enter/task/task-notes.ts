import type { Draft } from '$lib/types';
import { ApiError, loadDocument, saveDocument, stableDocumentId } from '$lib/workspace';
import { enterName, type Task } from './tasks';

const noteType = 'enter_task_note';

export function taskNoteKey(workspaceId: string, entryId: number) {
 return `${workspaceId}:${entryId}`;
}

function noteTarget(draft: Draft) {
 if (draft.doc_type !== noteType) return undefined;
 return draft.meta.links?.find(link => link.relation === 'part_of')?.targets[0];
}

export function taskNoteDrafts(drafts: Draft[], ownerId: number | undefined) {
 const notes = new Map<string, Draft>();
 if (ownerId === undefined) return notes;
 for (const draft of drafts) {
  if (draft.submitted_by !== ownerId) continue;
  const target = noteTarget(draft);
  if (target?.document_id && typeof target.enter_id === 'number') {
   notes.set(taskNoteKey(target.document_id, target.enter_id), draft);
  }
 }
 return notes;
}

export async function openTaskNote(task: Pick<Task, 'draft' | 'entry'>) {
 const workspaceId = task.draft.revision.document_id;
 const entryId = task.entry.id;
 const id = await stableDocumentId(`${noteType}:${taskNoteKey(workspaceId, entryId)}`);
 const meta = {links: [{relation: 'part_of', targets: [{document_id: workspaceId, enter_id: entryId}]}]};
 let current: Draft | null = null;
 try {
  current = await loadDocument(id);
 } catch (cause) {
  if (!(cause instanceof ApiError) || cause.status !== 404) throw cause;
 }
 if (current) {
  const target = noteTarget(current);
  if (current.submitted_by !== task.draft.submitted_by || target?.document_id !== workspaceId || target.enter_id !== entryId) {
   throw new Error('This draft is not the private note for this Enter.');
  }
 }
 return {
  initial: current?.body_md ?? '',
  async save(markdown: string) {
   if (!current && !markdown.trim()) return;
   current = await saveDocument({
    doc_type: noteType,
    title: `Notes for ${enterName(task.entry)}`,
    body_md: markdown,
    meta
   }, current, id);
  }
 };
}

export type TaskNote = Awaited<ReturnType<typeof openTaskNote>>;
