import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parse} from 'svelte/compiler';

test('both Join links keep visitors on the member site', {todo: 'Issue #31 — local registration'}, async () => {
  const source = await readFile(new URL('../src/lib/SignIn.svelte', import.meta.url), 'utf8');
  const {instance, fragment} = parse(source, {modern: true});
  const constants = new Map();
  for (const statement of instance.content.body) {
    if (statement.kind !== 'const') continue;
    for (const {id, init} of statement.declarations) constants.set(id.name, init?.value);
  }
  const links = [];
  function visit(nodes) {
    for (const node of nodes) {
      if (node.name === 'a' && node.fragment.nodes.some(child => child.data?.trim() === 'Join')) {
        const href = node.attributes.find(attr => attr.name === 'href')?.value;
        const value = Array.isArray(href) ? href[0] : href;
        links.push(value?.data ?? constants.get(value?.expression?.name));
      }
      if (node.fragment) visit(node.fragment.nodes);
    }
  }
  visit(fragment.nodes);
  assert.equal(links.length, 2);
  const site = 'https://my.regenerateskagit.org';
  for (const link of links) {
    assert.ok(link);
    assert.equal(new URL(link, site).origin, site);
  }
});
