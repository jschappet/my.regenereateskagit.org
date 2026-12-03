import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCommitStatuses, canDo, enterStatuses, getBranch, getDoEntries, normalizeStatuses } from '../src/routes/enter/entry-status.ts';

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
