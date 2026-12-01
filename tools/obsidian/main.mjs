import { Modal, Notice, Plugin, SuggestModal, parseYaml, requestUrl, stringifyYaml } from 'obsidian';
import { HeronSession, commitMarkdown, enterChanges, enterProperties, enterSlug, findEnter, hasEnterConflict, markdownLabel, origin, readTree, visibleEntries, workspaceOutline } from './heron.mjs';

const folder = 'Heron Enters';

function renderNote(workspace, revision, entry, slug) {
  const properties = {
    heron_workspace: workspace,
    heron_revision: revision,
    heron_enter: JSON.stringify(entry),
    title: entry.interest ?? '',
    slug,
    tags: entry.tags ?? [],
    location: typeof entry.location === 'object' && entry.location !== null
      ? JSON.stringify(entry.location) : entry.location ?? '',
    ...enterProperties(entry),
  };
  return `---\n${stringifyYaml(properties).trimEnd()}\n---\n${entry.notes ?? ''}`;
}

function readNote(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) throw new Error('Open an Enter note first.');
  const properties = parseYaml(match[1]) ?? {};
  const { heron_workspace: workspace, heron_revision: revision, heron_enter: snapshot, title } = properties;
  if (typeof workspace !== 'string' || !/^[\w-]+$/.test(workspace) || typeof revision !== 'string'
      || typeof snapshot !== 'string' || typeof title !== 'string') {
    throw new Error('This note is missing Heron properties or its title.');
  }
  const entry = JSON.parse(snapshot);
  if (!Number.isSafeInteger(entry?.id)) throw new Error('This note is missing its Enter ID.');
  return { workspace, revision, entry, properties, notes: source.slice(match[0].length) };
}

async function updateGenerated(vault, file, section, markdown) {
  const start = `<!-- heron-${section}:start -->`;
  const end = `<!-- heron-${section}:end -->`;
  const generated = [start, markdown, end].join('\n');
  await vault.process(file, source => {
    const before = source.indexOf(start);
    const after = source.lastIndexOf(end);
    if (before >= 0 && after > before) {
      return source.slice(0, before) + generated + source.slice(after + end.length);
    }
    return [source.trimEnd(), generated].filter(Boolean).join('\n\n') + '\n';
  });
}

class SignInModal extends Modal {
  constructor(app, onSubmit) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen() {
    this.setTitle('Sign in to Heron');
    const form = this.contentEl.createEl('form');
    const username = form.createEl('label', { text: 'Username' }).createEl('input', {
      attr: { autocomplete: 'username', required: '' },
    });
    const password = form.createEl('label', { text: 'Password' }).createEl('input', {
      type: 'password', attr: { autocomplete: 'current-password', required: '' },
    });
    form.createEl('button', { text: 'Sign in', type: 'submit' });
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.close();
      void this.onSubmit(username.value, password.value);
      password.value = '';
    });
    username.focus();
  }

  onClose() { this.contentEl.empty(); }
}

function choose(app, placeholder, items, label, onChoose) {
  class Picker extends SuggestModal {
    getSuggestions(query) {
      return items.filter(item => label(item).toLowerCase().includes(query.toLowerCase()));
    }

    renderSuggestion(item, element) { element.setText(label(item)); }
    onChooseSuggestion(item) { void onChoose(item); }
  }
  const picker = new Picker(app);
  picker.setPlaceholder(placeholder);
  picker.open();
}

export default class HeronEnterPlugin extends Plugin {
  session = new HeronSession(requestUrl);
  busy = false;

  onload() {
    this.addCommand({ id: 'login', name: 'Sign in', callback: () => this.login() });
    this.addCommand({ id: 'logout', name: 'Sign out', callback: () => this.run(async () => {
      await this.session.logout();
      new Notice('Signed out of Heron.');
    }) });
    this.addCommand({ id: 'browse', name: 'Browse Enters', callback: () => this.run(() => this.browse(), true) });
    this.addCommand({ id: 'save', name: 'Save Enter to Heron', callback: () => this.run(() => this.sync(true), true) });
    this.addCommand({ id: 'refresh', name: 'Refresh Enter from Heron', callback: () => this.run(() => this.sync(false), true) });
    this.addCommand({ id: 'details', name: 'View Enter details', callback: () => this.run(async () => {
      const { note } = await this.activeNote();
      const dialog = new Modal(this.app);
      dialog.setTitle('Saved Enter details');
      dialog.contentEl.createEl('pre', { text: JSON.stringify(note.entry, null, 2) });
      dialog.open();
    }) });
    this.addCommand({ id: 'web', name: 'Open in Heron', callback: () => this.run(async () => {
      const { note } = await this.activeNote();
      const url = new URL('/enter/', origin);
      url.searchParams.set('workspace', note.workspace);
      window.open(url.href, '_blank', 'noopener');
    }) });
  }

  onunload() { this.session.clear(); }

  login(afterLogin) {
    new SignInModal(this.app, async (username, password) => {
      const signedIn = await this.run(async () => {
        await this.session.login(username, password);
        new Notice('Signed in to Heron.');
        return true;
      });
      if (signedIn && afterLogin) await this.run(afterLogin, true);
    }).open();
  }

  async run(action, needsLogin = false) {
    if (this.busy) return new Notice('Heron is already working on a request.');
    if (needsLogin && !this.session.signedIn) return this.login(action);
    this.busy = true;
    try { return await action(); }
    catch (error) {
      const conflict = [409, 412].includes(error.status);
      new Notice(conflict
        ? 'This workspace changed in Heron. Your local edits are still in this note.'
        : error.status === 401 ? 'Your Heron session expired. Sign in and try again.' : error.message, 8000);
    } finally { this.busy = false; }
  }

  async browse() {
    const workspaces = await this.session.workspaces();
    if (!workspaces.length) return new Notice('No Enter workspaces found.');
    choose(this.app, 'Choose an Enter workspace', workspaces, draft => draft.title, draft => this.run(async () => {
      await this.openWorkspace(await this.session.workspace(draft.revision.document_id));
    }));
  }

  async openWorkspace(draft) {
    const { document_id: workspace, revision_id: revision } = draft.revision;
    if (!/^[\w-]+$/.test(workspace)) throw new Error('Invalid Heron workspace ID.');
    const tree = readTree(draft);
    const entries = visibleEntries(tree);
    const vault = this.app.vault;
    const marker = `<!-- heron-workspace: ${workspace} -->`;
    const pathKey = path => path.normalize('NFC').toLowerCase();
    const occupied = new Set(vault.getAllLoadedFiles().map(file => pathKey(file.path)));
    const isOccupied = path => occupied.has(pathKey(path)) || vault.getAbstractFileByPath(path);

    const files = vault.getMarkdownFiles();
    let index;
    for (const file of files) {
      if (file.name !== 'workspace.md') continue;
      const project = file.parent;
      const inHeronFolder = project?.parent?.path === folder;
      const atRoot = project?.parent?.path === '/';
      if (!inHeronFolder && !atRoot) continue;
      if (!(await vault.read(file)).startsWith(marker + '\n')) continue;
      index = file;
      if (inHeronFolder) break;
    }

    if (!isOccupied(folder)) await vault.createFolder(folder);
    if (!index || index.parent.parent.path !== folder) {
      const stem = index?.parent.name ?? enterSlug(draft.title);
      let projectPath = `${folder}/${stem}`;
      for (let suffix = 2; isOccupied(projectPath); suffix++) projectPath = `${folder}/${stem}_${suffix}`;
      if (index) {
        await this.app.fileManager.renameFile(index.parent, projectPath);
        index = vault.getAbstractFileByPath(`${projectPath}/workspace.md`);
      } else {
        await vault.createFolder(projectPath);
        index = await vault.create(`${projectPath}/workspace.md`, marker + '\n');
      }
    }

    const destination = index.parent.path;
    const notes = new Map();
    for (const file of vault.getMarkdownFiles()) {
      if (file.parent?.path !== destination && file.parent?.path !== folder) continue;
      const source = await vault.read(file);
      let note;
      try { note = readNote(source); }
      catch { continue; }
      if (note.workspace === workspace && (!notes.has(note.entry.id) || file.parent.path === destination)) {
        notes.set(note.entry.id, file);
      }
    }

    const filenames = new Map();
    for (const entry of entries) {
      let file = notes.get(entry.id);
      if (!file || file.parent.path !== destination) {
        const stem = enterSlug(entry.interest);
        let path = `${destination}/${stem}.md`;
        for (let suffix = 2; isOccupied(path); suffix++) path = `${destination}/${stem}_${suffix}.md`;
        const slug = path.slice(destination.length + 1, -3);
        if (file) {
          await this.app.fileManager.renameFile(file, path);
          await this.app.fileManager.processFrontMatter(file, properties => { properties.slug = slug; });
        } else {
          file = await vault.create(path, renderNote(workspace, revision, entry, slug));
        }
        occupied.add(pathKey(path));
      }
      filenames.set(entry.id, file.name);
    }

    await this.importCommits(destination, tree, filenames);
    const title = draft.title.replace(/\s+/g, ' ');
    await updateGenerated(vault, index, 'outline', [
      `# ${title}`, '', '[Completed commits](./completed/index.md)', '', workspaceOutline(entries, filenames),
    ].join('\n'));
    await this.app.workspace.getLeaf(false).openFile(index);
  }

  async importCommits(destination, tree, filenames) {
    const vault = this.app.vault;
    const completed = `${destination}/completed`;
    if (!vault.getAbstractFileByPath(completed)) await vault.createFolder(completed);
    const indexPath = `${completed}/index.md`;
    const index = vault.getAbstractFileByPath(indexPath) ?? await vault.create(indexPath, '');
    const existing = new Map();
    for (const file of vault.getMarkdownFiles()) {
      if (file.parent?.path !== completed || file.path === indexPath) continue;
      const marker = /^<!-- heron-commit: ([^\n]+) -->/.exec(await vault.read(file));
      if (marker) existing.set(marker[1], file);
    }

    const entries = new Map(tree.entries.map(entry => [entry.id, entry]));
    const lines = ['# Completed commits', ''];
    const commits = (tree.commits ?? []).filter(commit => commit.savedAt)
      .sort((left, right) => right.savedAt.localeCompare(left.savedAt));
    for (const commit of commits) {
      const id = encodeURIComponent(commit.id);
      const title = entries.get(commit.startingEnterId)?.interest || 'Commit';
      const date = commit.savedAt.slice(0, 10);
      let file = existing.get(id);
      if (!file) {
        const stem = enterSlug(`${date} ${title}`);
        let path = `${completed}/${stem}.md`;
        for (let suffix = 2; vault.getAbstractFileByPath(path); suffix++) path = `${completed}/${stem}_${suffix}.md`;
        file = await vault.create(path, `<!-- heron-commit: ${id} -->\n`);
        existing.set(id, file);
      }
      await updateGenerated(vault, file, 'commit-details', commitMarkdown(commit, title, entries, filenames));
      lines.push(`- [${markdownLabel(date + ' · ' + title)}](./${encodeURIComponent(file.name)})`);
    }
    if (!commits.length) lines.push('No saved commits yet.');
    await updateGenerated(vault, index, 'commit-index', lines.join('\n'));
  }

  async activeNote() {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') throw new Error('Open an Enter note first.');
    const source = await this.app.vault.read(file);
    return { file, source, note: readNote(source) };
  }

  async sync(save) {
    const { file, source, note } = await this.activeNote();
    const changes = enterChanges(note.entry, note.properties, note.notes);
    if (!save && Object.keys(changes).length) {
      throw new Error('This note has local edits. Save them or copy them before refreshing.');
    }
    let draft = await this.session.workspace(note.workspace);
    if (save && draft.revision.revision_id !== note.revision) {
      const current = findEnter(readTree(draft), note.entry.id);
      if (hasEnterConflict(note.entry, current, changes)) {
        throw new Error('This Enter changed in Heron. Your local edits are still in this note.');
      }
    }
    if (save) {
      draft = await this.session.save(draft, note.entry.id, changes);
    }
    const entry = findEnter(readTree(draft), note.entry.id);
    await this.app.vault.process(file, latest => {
      if (source !== latest) {
        throw new Error(save
          ? 'Heron saved the submitted edits. Newer local edits are intact. Reconcile them before saving again.'
          : 'The note changed while refreshing. Your local edits are intact.');
      }
      return renderNote(note.workspace, draft.revision.revision_id, entry, note.properties.slug ?? file.basename);
    });
    new Notice(save ? 'Enter saved to Heron.' : 'Enter refreshed from Heron.');
  }
}
