import { addressLocation, mapLocation } from '../../src/lib/enter-location.mjs';
import { createApiClient } from '../../vendor/heron-api-client/heron-client.mjs';

export const origin = 'https://my.regenerateskagit.org';
const workspaceType = 'enter_workspace';

export function visibleEntries(tree) {
  const byId = new Map(tree.entries.map(entry => [entry.id, entry]));
  const trashed = new Set(tree.trashedIds);
  return tree.entries.filter(entry => {
    const seen = new Set();
    for (let current = entry; current; current = byId.get(current.parentId)) {
      if (trashed.has(current.id) || seen.has(current.id)) return false;
      if (current.parentId === null) return true;
      seen.add(current.id);
    }
    return false;
  });
}

export function readTree(draft) {
  if (draft?.doc_type !== workspaceType) throw new Error('This document is not an Enter workspace.');
  const tree = JSON.parse(draft.details);
  if (tree?.version !== 1 || !Array.isArray(tree.entries) || !Array.isArray(tree.trashedIds)) {
    throw new Error('Unsupported Enter workspace format.');
  }
  return tree;
}

export function findEnter(tree, id) {
  const entry = visibleEntries(tree).find(entry => entry.id === id);
  if (!entry) throw new Error('This Enter is unavailable or in the trash.');
  return entry;
}

export function enterSlug(title) {
  const words = (title ?? '').normalize('NFC').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
  const slug = Array.from(words).slice(0, 55).join('').replace(/_+$/, '') || 'untitled_enter';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(slug) ? 'enter_' + slug : slug;
}

export function workspaceOutline(entries, filenames) {
  const children = new Map();
  for (const entry of entries) {
    if (!children.has(entry.parentId)) children.set(entry.parentId, []);
    children.get(entry.parentId).push(entry);
  }

  const lines = [];
  const pending = (children.get(null) ?? []).map(entry => ({ entry, depth: 0 })).reverse();
  while (pending.length) {
    const { entry, depth } = pending.pop();
    const label = (entry.interest || 'Untitled Enter').replace(/\s+/g, ' ').replace(/[\\\[\]]/g, '\\$&');
    lines.push(`${'  '.repeat(depth)}- [${label}](./${encodeURIComponent(filenames.get(entry.id))})`);
    for (const child of (children.get(entry.id) ?? []).slice().reverse()) {
      pending.push({ entry: child, depth: depth + 1 });
    }
  }
  return lines.join('\n') || 'No Enters in this workspace.';
}

export function markdownLabel(text) {
  return text.replace(/\s+/g, ' ').replace(/[\\\[\]]/g, '\\$&');
}

export function commitMarkdown(commit, title, entries, filenames) {
  const lines = [`# ${markdownLabel(title)}`, '', `Saved ${commit.savedAt}`];
  const { startDate, endDate, estimatedMinutes } = commit.timing ?? {};
  if (startDate || endDate) lines.push(`Planned dates: ${[startDate, endDate].filter(Boolean).join(' – ')}`);
  if (estimatedMinutes != null) lines.push(`Estimated time: ${estimatedMinutes} minutes`);
  for (const result of commit.results ?? []) {
    const name = markdownLabel(entries.get(result.entryId)?.interest || `Enter #${result.entryId}`);
    const filename = filenames.get(result.entryId);
    const label = filename ? `[${name}](../${encodeURIComponent(filename)})` : name;
    lines.push('', `## ${label}`, '', `Status: ${{ done: 'Done', postponed: 'Postponed' }[result.status] ?? 'Unrecorded'}`);
    if (result.completedOn) lines.push(`Completed: ${result.completedOn}`);
    if (result.actualMinutes != null) lines.push(`Time spent: ${result.actualMinutes} minutes`);
    if (result.notes) lines.push('', result.notes);
    for (const [label, photo] of [['Before photo', result.beforePhoto], ['After photo', result.afterPhoto]]) {
      if (!photo) continue;
      let url;
      try { url = new URL(photo, origin); } catch { continue; }
      if (['http:', 'https:'].includes(url.protocol)) lines.push('', `[${label}](<${url.href}>)`);
    }
  }
  if (commit.storyMarkdown?.trim()) lines.push('', '## Story', '', commit.storyMarkdown);
  return lines.join('\n');
}

function sameValue(left, right) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date && Object.is(left.getTime(), right.getTime());
  }
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && sameValue(left[key], right[key]));
}

const reservedProperties = new Set(['heron_workspace', 'heron_revision', 'heron_enter', 'title', 'slug', 'tags', 'location']);

export function enterProperties(entry) {
  return Object.fromEntries(Object.entries(entry.obsidian_properties ?? {}).filter(([key]) => !reservedProperties.has(key)));
}

export function enterChanges(entry, properties, notes) {
  let tags = Object.hasOwn(properties, 'tags') ? properties.tags : entry.tags;
  if (typeof tags === 'string') tags = tags.split(/[,\s]+/);
  tags ??= [];
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string')) {
    throw new Error('Tags must be a list of text values.');
  }
  tags = [...new Set(tags.map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))];
  let location = Object.hasOwn(properties, 'location') ? properties.location ?? '' : entry.location ?? '';
  if (typeof location === 'string' && location.trimStart().startsWith('{')) location = JSON.parse(location);
  if (typeof location !== 'string' && !sameValue(location, entry.location)) {
    let checked;
    if (location?.kind === 'address' && ['city', 'street'].includes(location.precision)
        && ['address', 'city', 'state'].every(key => typeof location[key] === 'string')) {
      checked = addressLocation(location, location.precision);
    } else if (location?.kind === 'map' && ['area', 'pin'].includes(location.precision)) {
      checked = mapLocation(location.latitude, location.longitude, location.precision);
    }
    if (!checked) throw new Error('Location must be text or a valid Heron address or map location.');
    location = checked;
  }
  const custom = Object.fromEntries(Object.entries(properties).filter(([key]) => !reservedProperties.has(key)));
  const values = { interest: properties.title, notes, tags, location, obsidian_properties: custom };
  const baseline = { ...entry, notes: entry.notes ?? '', tags: entry.tags ?? [],
    location: entry.location ?? '', obsidian_properties: enterProperties(entry) };
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => !sameValue(value, baseline[key])));
}

export function hasEnterConflict(baseline, current, changes) {
  return Object.keys(changes).some(key => {
    const previous = key === 'obsidian_properties' ? enterProperties(baseline) : baseline[key];
    const latest = key === 'obsidian_properties' ? enterProperties(current) : current[key];
    return !sameValue(previous, latest) && !sameValue(changes[key], latest);
  });
}

export function updateDetails(draft, id, changes) {
  const tree = readTree(draft);
  const original = findEnter(tree, id);
  return JSON.stringify({
    ...tree,
    entries: tree.entries.map(entry => entry === original ? { ...entry, ...changes } : entry),
  });
}

export class HeronSession {
  #cookie;
  #api;
  #requestUrl;

  constructor(requestUrl) {
    this.#requestUrl = requestUrl;
    this.#api = createApiClient({ baseUrl: origin, getToken: () => null, fetch: this.#send.bind(this) });
  }

  get signedIn() { return Boolean(this.#cookie); }

  clear() {
    this.#cookie = undefined;
    this.#api.invalidateCapabilities();
  }

  async login(username, password) {
    this.clear();
    try {
      const response = await this.#send(origin + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username, password }).toString(),
      });
      if (response.status >= 400 || !this.#cookie) throw new Error('Heron did not accept the sign-in.');
      const profile = await this.#api.call('profile_json');
      if (!profile?.authenticated) throw new Error('Heron did not confirm the session.');
    } catch (error) {
      this.clear();
      throw error;
    }
  }

  async logout() {
    try { if (this.signedIn) await this.#api.call('logout'); }
    finally { this.clear(); }
  }

  async workspaces() {
    const result = await this.#api.call('content_list', { mine: true, docType: workspaceType });
    return result.drafts.filter(draft => draft.doc_type === workspaceType);
  }

  async workspace(documentId) {
    return this.#api.call('content_document', { document_id: documentId });
  }

  async save(draft, id, changes) {
    // Match the document fields preserved by the iOS Enter workspace client.
    const fields = ['doc_type', 'title', 'body_md', 'meta', 'author', 'description', 'tags'];
    const payload = Object.fromEntries(fields.filter(key => Object.hasOwn(draft, key)).map(key => [key, draft[key]]));
    payload.details = updateDetails(draft, id, changes);
    return this.#api.call('content_update', { id: draft.id }, payload, {
      headers: { 'If-Match': `"${draft.revision.revision_id}"` },
    });
  }

  async #send(address, options = {}) {
    const url = new URL(address);
    if (url.origin !== origin || url.username || url.password) throw new Error('Invalid Heron endpoint.');
    const headers = Object.fromEntries(new Headers(options.headers));
    if (this.#cookie) headers.cookie = this.#cookie;

    const response = await this.#requestUrl({
      url: url.href,
      method: options.method,
      headers,
      body: options.body,
      throw: false,
    });
    if (url.pathname === '/api/auth/login' && response.status === 200) {
      const cookies = Object.entries(response.headers)
        .find(([name]) => name.toLowerCase() === 'set-cookie')?.[1];
      this.#cookie = /(?:^|,\s*)(revillage_session=[^;,\s]+)/i.exec(String(cookies ?? ''))?.[1];
    }
    if (response.status === 401) this.clear();

    const responseHeaders = new Headers();
    for (const [name, value] of Object.entries(response.headers)) {
      if (name.toLowerCase() === 'content-type') responseHeaders.set(name, value);
    }
    const body = [204, 205, 304].includes(response.status) ? null : response.text;
    return new Response(body, { status: response.status, headers: responseHeaders });
  }
}
