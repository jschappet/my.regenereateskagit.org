import assert from 'node:assert/strict';
import test from 'node:test';
import { HeronSession, commitMarkdown, enterChanges, enterProperties, enterSlug, hasEnterConflict, findEnter, readTree, updateDetails, visibleEntries, workspaceOutline } from './heron.mjs';

const tree = {
  version: 1,
  entries: [
    { id: 1, parentId: null, interest: 'Dinner', notes: 'Draft', tags: ['food'], location: { city: 'Mount Vernon' } },
    { id: 2, parentId: 1, interest: 'Recipe', notes: 'Keep', attachments: ['recipe.md'] },
    { id: 3, parentId: null },
    { id: 4, parentId: 3 },
  ],
  trashedIds: [3],
  commits: [{ id: 'dinner', startingEnterId: 1, results: [{ entryId: 2 }] }],
};
const draft = { doc_type: 'enter_workspace', details: JSON.stringify(tree) };

test('saving one Enter preserves its other fields, neighboring Enters, and Commits', () => {
  const result = JSON.parse(updateDetails(draft, 1, { interest: 'Thanksgiving', notes: '# Notes\n\nRecipe' }));
  assert.deepEqual(result, {
    ...tree,
    entries: [
      { ...tree.entries[0], interest: 'Thanksgiving', notes: '# Notes\n\nRecipe' },
      ...tree.entries.slice(1),
    ],
  });
});

test('browsing and saving exclude trashed branches', () => {
  assert.deepEqual(visibleEntries(readTree(draft)).map(entry => entry.id), [1, 2]);
  assert.throws(() => findEnter(tree, 4), /unavailable or in the trash/);
  assert.throws(() => updateDetails(draft, 4, {}), /unavailable or in the trash/);
});

test('the workspace outline links to actual filenames and nests visible descendants', () => {
  const entries = visibleEntries({
    ...tree,
    entries: [...tree.entries, { id: 5, parentId: 2, interest: 'Recipe [notes]' }],
  });
  const filenames = new Map([[1, 'dinner.md'], [2, 'recipe_2.md'], [5, 'recipe_notes.md']]);
  assert.equal(workspaceOutline(entries, filenames), [
    '- [Dinner](./dinner.md)',
    '  - [Recipe](./recipe_2.md)',
    String.raw`    - [Recipe \[notes\]](./recipe_notes.md)`,
  ].join('\n'));
  assert.equal(workspaceOutline([], new Map()), 'No Enters in this workspace.');
});

test('Enter titles produce portable note names', () => {
  assert.equal(enterSlug('Demo Project'), 'demo_project');
  assert.equal(enterSlug('Dinner: [Notes]/Recipes?'), 'dinner_notes_recipes');
  assert.equal(enterSlug(' .. '), 'untitled_enter');
  assert.equal(enterSlug('CON'), 'enter_con');
});

test('tags, location, and custom properties round trip while IDs stay reserved', () => {
  const entry = tree.entries[0];
  const changes = enterChanges(entry, {
    title: entry.interest, tags: ['#food', 'family', 'family'], location: 'Skagit Valley',
    status: 'planned', heron_workspace: 'reserved', slug: 'dinner',
  }, entry.notes);
  const saved = JSON.parse(updateDetails(draft, entry.id, changes)).entries[0];
  assert.deepEqual(saved.tags, ['food', 'family']);
  assert.equal(saved.location, 'Skagit Valley');
  assert.deepEqual(enterProperties(saved), { status: 'planned' });
  assert.equal(saved.id, entry.id);
  assert.equal(hasEnterConflict(entry, { ...entry, tags: ['server'] }, changes), true);
  assert.equal(hasEnterConflict(entry, { ...entry, notes: 'Server edit' }, changes), false);
  assert.deepEqual(enterChanges(entry, { title: entry.interest }, entry.notes), {});
});

test('a saved commit renders its Enter links, results, and Story', () => {
  const markdown = commitMarkdown({
    savedAt: '2026-12-01T18:00:00Z',
    results: [{ entryId: 2, status: 'done', actualMinutes: 0, notes: 'Made it.' }],
    storyMarkdown: 'Dinner was ready.',
  }, 'Dinner', new Map([[2, tree.entries[1]]]), new Map([[2, 'recipe.md']]));
  assert.match(markdown, /\[Recipe\]\(\.\.\/recipe\.md\)/);
  assert.match(markdown, /Status: Done\nTime spent: 0 minutes\n\nMade it\./);
  assert.match(markdown, /## Story\n\nDinner was ready\./);
});

test('Obsidian transport passes the session cookie and revision on save', async () => {
  const calls = [];
  const json = value => ({ status: 200, headers: { 'Content-Type': 'application/json' }, text: JSON.stringify(value) });
  const session = new HeronSession(async request => {
    calls.push(request);
    switch (new URL(request.url).pathname) {
      case '/api/auth/login':
        return { ...json({}), headers: { 'Set-Cookie': 'revillage_session=test%3D; Secure; HttpOnly' } };
      case '/api/config/capabilities':
        return json([
          { key: 'profile_json', method: 'GET', url: '/profile' },
          { key: 'content_update', method: 'PUT', url: '/drafts/{id}' },
        ]);
      case '/profile':
        return json({ authenticated: true });
      case '/drafts/1':
        return { status: 401, headers: {}, text: 'Session expired' };
      default:
        throw new Error('Unexpected request');
    }
  });
  await session.login('test user', 'test password');
  assert.equal(calls[0].body, 'username=test+user&password=test+password');
  assert.equal(calls[2].headers.cookie, 'revillage_session=test%3D');
  await assert.rejects(session.save({ ...draft, id: 1, revision: { revision_id: 'rev' } }, 1, { notes: 'Updated' }),
    { status: 401 });
  assert.equal(calls[3].headers['if-match'], '"rev"');
  assert.equal(calls[3].headers.cookie, 'revillage_session=test%3D');
  assert.equal(session.signedIn, false);
});
