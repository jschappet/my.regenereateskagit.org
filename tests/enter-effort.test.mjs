import assert from 'node:assert/strict';
import test from 'node:test';
import { effortTotals, formatEffort, taskEffortKey } from '../src/routes/enter/task/effort.ts';

test('effort totals separate tasks and workspaces and exclude other ledger activity', () => {
 const work = (workspace, entry, minutes, activity = 'enter_effort') => ({
  to_entity: workspace, quantity_value: 0.5,
  details: { activity, details: { enter_id: entry, duration_minutes: minutes } }
 });
 const totals = effortTotals([
  work('one', 1, 45), work('one', 1, undefined), work('one', 2, 10),
  work('two', 1, 20), work('one', 1, 90, 'volunteer')
 ]);
 assert.equal(totals.get(taskEffortKey('one', 1)), 75);
 assert.equal(totals.get(taskEffortKey('one', 2)), 10);
 assert.equal(totals.get(taskEffortKey('two', 1)), 20);
 assert.equal(formatEffort(75), '1 hr 15 min');
 assert.equal(formatEffort(0), '0 min');
});
