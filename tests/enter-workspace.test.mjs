import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommitStatuses, canComplete, canDo, currentWorkSets, enterStatuses, finishCommittedEnter, finishWorkSet, workCompletionEntries, getBranch, getDoEntries, normalizeStatuses, openCommittedEnters, reopenIncompleteParents } from '../src/routes/enter/entry-status.ts';

test('legacy Enters inherit their latest recorded outcome and explicit statuses take priority', () => {
 const entries = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4, status: 'Shared' }];
 const commits = [
  { savedAt: '2026-01-03', results: [{ entryId: 2, status: 'postponed' }, { entryId: 3, status: 'done' }] },
  { savedAt: '2026-01-02', results: [{ entryId: 2, status: 'done' }, { entryId: 4, status: 'done' }] }
 ];
 assert.deepEqual(normalizeStatuses(entries, commits).map(entry => entry.status),
  ['Active', 'Pending', 'Completed', 'Shared']);
});

test('Do includes only the selected branch and excludes terminal items from selection', () => {
 const entries = [
  { id: 1, parentId: null, status: 'Active' },
  { id: 2, parentId: 1, status: 'In Progress' },
  { id: 3, parentId: 1, status: 'Active' },
  { id: 4, parentId: 2, status: 'Closed' },
  { id: 5, parentId: 4, status: 'Pending' },
  { id: 6, parentId: 2, status: 'Completed' },
  { id: 7, parentId: null, status: 'Shared' }
 ];
 const branch = getBranch(entries, 2);
 assert.deepEqual(branch.map(entry => entry.id), [2, 4, 5, 6]);
 assert.deepEqual(branch.filter(canDo).map(entry => entry.id), [2, 5]);
 assert.deepEqual(getDoEntries(branch).map(({ id, parentId }) => [id, parentId]), [[2, 1], [5, 2]]);
 assert.equal(branch.find(entry => entry.id === 5).parentId, 4);
 assert.deepEqual(enterStatuses.filter(status => canDo({ status })), ['Active', 'In Progress', 'Pending', 'Shared']);
});

test('saving a commit updates changed outcomes and preserves manually set statuses for unchanged results', () => {
 const entries = [{ id: 1, status: 'In Progress' }, { id: 2, status: 'Active' }, { id: 3, status: 'Shared' }];
 const previous = { results: [{ entryId: 1, status: '' }, { entryId: 2, status: '' }, { entryId: 3, status: 'done' }] };
 const updated = { results: [{ entryId: 1, status: 'done' }, { entryId: 2, status: 'postponed' }, { entryId: 3, status: 'done' }] };
 assert.deepEqual(applyCommitStatuses(entries, updated, previous).map(entry => entry.status),
  ['Completed', 'Pending', 'Shared']);
});

test('new work sets mark only selected unfinished Enters in progress and link to the latest set', () => {
 const entries = [{ id: 1, status: 'Active' }, { id: 2, status: 'Pending' }, { id: 3, status: 'Shared' }];
 const earlier = { id: 'earlier', savedAt: '2026-01-01', results: [{ entryId: 1, status: '' }] };
 const latest = { id: 'latest', savedAt: '2026-01-02', results: [{ entryId: 1, status: '' }, { entryId: 2, status: '' }] };
 const changed = applyCommitStatuses(entries, latest, undefined);
 assert.deepEqual(changed.map(entry => entry.status), ['In Progress', 'In Progress', 'Shared']);
 assert.deepEqual([...currentWorkSets([earlier, latest])], [[1, 'latest'], [2, 'latest']]);
 assert.deepEqual(normalizeStatuses(entries, [earlier, latest], true).map(entry => entry.status), ['In Progress', 'Pending', 'Shared']);

 const editedEarlier = { ...earlier, results: [{ entryId: 1, status: 'done' }] };
 assert.deepEqual(applyCommitStatuses(changed, editedEarlier, earlier, [latest]), changed);
 const completed = { ...latest, results: [{ entryId: 1, status: 'done' }, { entryId: 2, status: '' }] };
 assert.deepEqual([...currentWorkSets([earlier, completed])], [[2, 'latest']]);
 assert.equal(applyCommitStatuses(changed, completed, latest)[0].status, 'Completed');
});

test('completion requires all visible descendants to be completed, including grandchildren', () => {
 const entries = [
  { id: 1, parentId: null, status: 'Completed' },
  { id: 2, parentId: 1, status: 'Completed' },
  { id: 3, parentId: 2, status: 'Closed' },
  { id: 4, parentId: null, status: 'Completed' }
 ];
 assert.equal(canComplete(entries, 1), false);
 assert.equal(canComplete(entries, 2), false);
 assert.equal(canComplete(entries, 3), true);
 assert.deepEqual(reopenIncompleteParents(entries, entries).map(entry => entry.status),
  ['Active', 'Active', 'Closed', 'Completed']);
 const withoutTrashedTask = entries.filter(entry => entry.id !== 3);
 assert.equal(canComplete(withoutTrashedTask, 1), true);
 assert.deepEqual(reopenIncompleteParents(entries, withoutTrashedTask), entries);
});

test('adding an Active Baby reopens its parent even if the parent was In Progress', () => {
 const entries = [
  { id: 1, parentId: null, status: 'Completed' },
  { id: 2, parentId: 1, status: 'In Progress' },
  { id: 3, parentId: 2, status: 'Active' }
 ];
 assert.deepEqual(reopenIncompleteParents(entries, entries, 2).map(entry => entry.status),
  ['Active', 'Active', 'Active']);
});

test('Todo work uses the latest commitment per visible Enter and keeps postponed work open', () => {
 const entries = [
  { id: 1, status: 'In Progress' }, { id: 2, status: 'Pending' },
  { id: 3, status: 'Active' }, { id: 4, status: 'Closed' }, { id: 5, status: 'Active' },
  { id: 6, status: 'Completed' }
 ];
 const older = { id: 'older', results: entries.filter(entry => entry.id !== 5).map(entry => ({ entryId: entry.id, status: '' })) };
 const newer = { id: 'newer', results: [
  { entryId: 1, status: '' }, { entryId: 2, status: 'postponed' }, { entryId: 3, status: 'done' },
  { entryId: 7, status: '' }
 ] };
 assert.deepEqual(openCommittedEnters(entries, [older, newer]).map(({ entry, commit, status }) => [entry.id, commit.id, status]),
  [[1, 'newer', ''], [2, 'newer', 'postponed']]);
});

test('Todo keeps a reopened committed parent visible while descendants block completion', () => {
 const entries = [
  { id: 1, parentId: null, status: 'Active' },
  { id: 2, parentId: 1, status: 'Completed' },
  { id: 3, parentId: 2, status: 'Active' }
 ];
 const commits = [{ id: 'previous', results: [{ entryId: 1, status: 'done' }] }];
 const [parent] = openCommittedEnters(entries, commits);
 assert.equal(parent.entry.id, 1);
 assert.deepEqual(parent.blockers.map(entry => entry.id), [3]);
 assert.deepEqual(openCommittedEnters(entries.map(entry => ({ ...entry, status: 'Completed' })), commits), []);
});

test('quick complete updates only the selected Enter and its latest work set after its subtasks are done', () => {
 const entries = [
  { id: 1, parentId: null, status: 'In Progress' },
  { id: 2, parentId: 1, status: 'In Progress' }
 ];
 const results = [{ entryId: 1, status: '' }, { entryId: 2, status: '' }];
 const commits = [{ id: 'earlier', results }, { id: 'latest', results }];
 const tree = { version: 1, entries, trashedIds: [], commits };
 const finish = (workspace, id) => finishCommittedEnter(workspace, workspace.entries, id, '2026-12-04', '2026-12-04T20:00:00Z');

 assert.equal(finish(tree, 1), undefined);
 const withChildDone = finish(tree, 2);
 assert.deepEqual(withChildDone.entries.map(item => item.status), ['In Progress', 'Completed']);
 assert.equal(withChildDone.commits[0], commits[0]);
 assert.deepEqual(withChildDone.commits[1].results[1], { entryId: 2, status: 'done', completedOn: '2026-12-04' });
 assert.equal(finish(withChildDone, 1).entries[0].status, 'Completed');
});

test('task completion saves the selected work set and preserves postponed and unselected descendants', () => {
 const entries = [
  { id: 1, parentId: null, status: 'In Progress' },
  { id: 2, parentId: 1, status: 'In Progress' },
  { id: 3, parentId: 2, status: 'In Progress' },
  { id: 4, parentId: 1, status: 'Active' },
  { id: 5, parentId: 1, status: 'Completed' }
 ];
 const commit = {
  id: 'set', startingEnterId: 1, storyMarkdown: 'Story in progress',
  results: [1, 2, 3, 5].map(entryId => ({ entryId, status: entryId === 5 ? 'done' : '', notes: 'Field note' }))
 };
 const tree = { entries, commits: [commit] };
 assert.deepEqual(workCompletionEntries(entries, 1, tree.commits).map(entry => entry.id), [1, 2, 3]);
 const updated = finishWorkSet(tree, entries, 1, new Set([3]), '2026-12-09', '2026-12-09T20:00:00Z', commit);
 assert.deepEqual(updated.entries.map(entry => entry.status), ['Completed', 'Completed', 'Pending', 'Active', 'Completed']);
 assert.deepEqual(reopenIncompleteParents(updated.entries, updated.entries, undefined, updated.commits), updated.entries);
 assert.equal(updated.commits[0].storyMarkdown, commit.storyMarkdown);
 assert.equal(updated.commits[0].results[1].notes, 'Field note');
 assert.equal(updated.commits[0].results[1].completedOn, '2026-12-09');
 assert.equal(updated.commits[0].results[2].completedOn, '');
 assert.equal(updated.commits[0].results[3], commit.results[3]);
 const withNewWork = [...updated.entries, { id: 6, parentId: 2, status: 'Active' }];
 assert.deepEqual(reopenIncompleteParents(withNewWork, withNewWork, undefined, updated.commits).slice(0, 2).map(entry => entry.status),
  ['Active', 'Active']);
});
