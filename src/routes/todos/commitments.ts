import type { Entry, EnterPhoto } from '../enter/sample-tree';
import type { WorkspaceTree, WorkCommit } from '../enter/workspaces';
import type { Prompt } from '../enter/reflections';

export type TaskEdit =
 | { kind: 'notes'; value: string }
 | { kind: 'reflection'; key: Prompt['label']; value: string }
 | { kind: 'photo'; photo: EnterPhoto }
 | { kind: 'status'; done: boolean; date: string; notes?: string };

function editEntry(entry: Entry, edit: Exclude<TaskEdit, {kind:'status'}>): Entry {
 if (edit.kind === 'notes') return { ...entry, md_body: edit.value };
 if (edit.kind === 'photo') return { ...entry, photos: [...(entry.photos ?? []), edit.photo] };
 const reflections = { ...entry.metadata?.reflections };
 if (edit.value.trim()) reflections[edit.key] = edit.value.trim();
 else delete reflections[edit.key];
 return { ...entry, metadata: { ...entry.metadata, reflections } };
}

// A task may have been committed again. Only its most recent commitment owns its current status.
export function committedTasks(entries: Entry[], commits: WorkCommit[]) {
 const owners = new Map<number, WorkCommit>();
 for (const commit of commits) for (const result of commit.results) owners.set(result.entryId, commit);
 const byId = new Map(entries.map(entry => [entry.id, entry]));
 const groups = new Map<WorkCommit, Entry[]>();
 for (const entry of entries) {
  const owner = owners.get(entry.id);
  if (!owner || entry.status === 'Closed') continue;
  const group = groups.get(owner) ?? [];
  group.push(entry);
  groups.set(owner, group);
 }
 return Array.from(groups, ([commit, tasks]) => {
  // A selected starting entry represents the Work Set itself.
  const starting = tasks.find(item => item.id === commit.startingEnterId);
  const subtasks = tasks.filter(item => item !== starting);
  const ids = new Set(subtasks.map(item => item.id));
  const children = new Map<number | null, Entry[]>();
  for (const entry of subtasks) {
   let parent = entry.parentId;
   while (parent !== null && !ids.has(parent)) parent = byId.get(parent)?.parentId ?? null;
   const siblings = children.get(parent) ?? [];
   siblings.push(entry);
   children.set(parent, siblings);
  }
  const ordered: {entry:Entry; depth:number}[] = [];
  function visit(parent: number | null, depth: number) {
   for (const entry of children.get(parent) ?? []) {
    ordered.push({entry, depth});
    visit(entry.id, depth + 1);
   }
  }
  visit(null, 0);
  const ready = subtasks.every(entry => entry.status === 'Completed');
  const finished = ready && (starting ? starting.status === 'Completed' : !!commit.completedOn);
  return {commit, tasks:ordered, starting, ready, finished, root:byId.get(commit.startingEnterId) ?? tasks[0]};
 });
}

export function updateTask(tree: WorkspaceTree, visible: Entry[], commitId: string, id: number, edit: TaskEdit): WorkspaceTree {
 const commits = tree.commits ?? [];
 const owner = commits.findLast(c => c.results.some(r => r.entryId === id));
 const entry = visible.find(item => item.id === id);
 if (!owner || owner.id !== commitId || !entry || entry.status === 'Closed') throw new Error('This task is no longer in the Work Set.');
 if (edit.kind !== 'status') {
  if (entry.status === 'Completed') throw new Error('Reopen this task before editing it.');
  return {...tree, entries:tree.entries.map(item => item.id === id ? editEntry(item,edit) : item)};
 }
 const branch = new Set([id]);
 const children = new Map<number, number[]>();
 for (const item of visible) {
  if (item.parentId === null) continue;
  const list = children.get(item.parentId) ?? [];
  list.push(item.id);
  children.set(item.parentId,list);
 }
 for (const parent of branch) for (const child of children.get(parent) ?? []) branch.add(child);
 const isRoot = owner.startingEnterId === id;
 if (isRoot && edit.done) {
  const work = committedTasks(visible,commits).find(group => group.commit === owner);
  if (!work?.ready) throw new Error('Complete the subtasks in this Work Set first.');
 }
 // Subtasks are independently actionable, even when nested in the Idea Tree.
 // Exclude their descendants from the tree's automatic parent reopening rule.
 const excluded = visible.filter(item => item.id !== id && branch.has(item.id)
  && (!isRoot || item.status !== 'Completed')).map(item => item.id);
 const changed = new Set([id]);
 if (!edit.done && !isRoot && visible.some(item => item.id === owner.startingEnterId && item.status === 'Completed')
  && commits.findLast(c => c.results.some(r => r.entryId === owner.startingEnterId)) === owner) {
  changed.add(owner.startingEnterId);
 }
 const updated: WorkCommit = {...owner, completedOn:isRoot && edit.done ? edit.date : '', results:owner.results.map(result => changed.has(result.entryId) ? {
  ...result, status:edit.done ? 'done' : '', completedOn:edit.done ? edit.date : '',
  excludedDescendants:edit.done && excluded.length ? excluded : undefined
 } : result)};
 return {...tree, commits:commits.map(c => c === owner ? updated : c),
  entries:tree.entries.map(item => changed.has(item.id) ? {...item,
   ...(edit.done && item.id === id && edit.notes !== undefined ? {md_body:edit.notes} : {}),
   status:edit.done ? 'Completed' : 'In Progress'} : item)};
}

export function completeWorkSet(tree: WorkspaceTree, visible: Entry[], commitId: string, date: string): WorkspaceTree {
 const work = committedTasks(visible,tree.commits ?? []).find(group => group.commit.id === commitId);
 if (!work || work.finished || !work.ready) throw new Error('This Work Set is not ready to complete.');
 if (work.starting) return updateTask(tree,visible,commitId,work.starting.id,{kind:'status',done:true,date});
 // Some commitments include only selected children. Leave the unselected root alone.
 return {...tree,commits:tree.commits?.map(commit => commit === work.commit ? {...commit,completedOn:date} : commit)};
}

export type Filters = { query:string; tag:string; location:string; field:'due'|'created'; from:string; to:string; sort:'due'|'newest'|'oldest' };
export function defaultFilters(): Filters {
 return {query:'',tag:'',location:'',field:'due',from:'',to:'',sort:'due'};
}
type Searchable = { title:string; keywords:string; tags:string[]; locations:string[]; due:string; created:string };
export function filteredWork<T extends Searchable>(work:T[], f:Filters):T[] {
 const query = f.query.trim().toLowerCase();
 return work.filter(w => (!query || w.keywords.toLowerCase().includes(query))
  && (!f.tag || w.tags.includes(f.tag)) && (!f.location || w.locations.includes(f.location))
  && (!f.from || w[f.field] >= f.from) && (!f.to || !!w[f.field] && w[f.field] <= f.to))
  .sort((a,b) => (f.sort === 'due' ? (a.due || '9999').localeCompare(b.due || '9999')
   : f.sort === 'newest' ? b.created.localeCompare(a.created) : a.created.localeCompare(b.created))
   || a.title.localeCompare(b.title));
}

// Keep the complete source for progress counts and for reopening finished work.
export function visibleProjects<T extends {finished?:boolean; tasks: {entry: Entry; depth:number}[]}>(projects:T[], showCompleted:boolean) {
 if (showCompleted) return projects;
 return projects.map(project => ({
  ...project, tasks:project.tasks.filter(task => task.entry.status !== 'Completed')
 })).filter(project => project.tasks.length > 0 || project.finished === false);
}
