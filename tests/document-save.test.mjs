import assert from 'node:assert/strict';
import test from 'node:test';
import { saveSession, useEditorStore } from '../src/store/editorStore.ts';
import { createAutoSaveScheduler, createDocumentSaver, nextExitTab } from '../src/utils/documentSave.ts';
import { pathMutationCoordinator } from '../src/utils/pathMutationCoordinator.ts';

const state = useEditorStore.getState;
const active = () => state().getActiveTab();
const disk = new Map();
let session;
const storage = { setItem: (_, value) => { session = JSON.parse(value); } };
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
const io = {
  readSaveTarget: async path => disk.get(path) ?? null,
  createFile: async (path, text) => {
    if (disk.has(path)) throw Error('文件已存在');
    disk.set(path, text);
  },
  saveFile: async (path, text, expected) => {
    if (disk.get(path) !== expected) throw Error('外部修改');
    disk.set(path, text);
  },
};

test.beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true);
  disk.clear();
  session = undefined;
});

function open(path = '/a', content = 'base') {
  if (path) disk.set(path, content);
  state().addTab({ path, content, language: 'plaintext', name: path ?? '未命名' });
  return active().id;
}

function gate() {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  return { wait, release };
}

test('a scratch name persists and saving keeps the chosen filename on both platforms', async () => {
  const id = open(null, 'draft');
  state().renameUnsavedTab(id, '未命名.md');
  assert.equal(session.tabs[0].name, '未命名.md');
  const docs = createDocumentSaver(io);
  await docs.save(active(), { kind: 'create', path: '/work/未命名.md' });
  state().renameUnsavedTab(id, 'other.md');
  state().updateContent(id, '# Heading');
  await docs.save(active());
  assert.equal(active().name, '未命名.md');
  assert.equal(disk.get('/work/未命名.md'), '# Heading');

  const copy = 'C:\\work\\untitled.md';
  await docs.save(active(), { kind: 'saveAs', path: copy });
  assert.equal(active().name, 'untitled.md');
  assert.equal(session.tabs[0].path, copy);
  assert.deepEqual([...disk.keys()], ['/work/未命名.md', copy]);
});

for (const kind of ['manual', 'create', 'saveAs']) {
  test(kind + ' preserves later input, updates the disk baseline and keeps the tab open', async () => {
    const entered = gate();
    const unblock = gate();
    const id = open(kind === 'create' ? null : '/a');
    const target = kind === 'manual' ? '/a' : '/b';
    const method = kind === 'manual' ? 'saveFile' : 'createFile';
    const docs = createDocumentSaver({ ...io, [method]: async (...args) => {
      entered.release();
      await unblock.wait;
      await io[method](...args);
    } });
    state().updateContent(id, 'revision 1');
    const saving = docs.save(active(), kind === 'manual' ? undefined : { kind, path: target });
    await entered.wait;
    state().updateContent(id, 'revision 2');
    let finished = false;
    const closing = docs.waitForSaves().then(() => { finished = true; });
    await Promise.resolve();
    assert.equal(finished, false);
    unblock.release();
    assert.equal(await saving, undefined);
    await closing;
    assert.equal(finished, true);
    assert.equal(disk.get(target), 'revision 1');
    assert.equal(active().path, target);
    assert.equal(active().diskContent, 'revision 1');
    assert.equal(active().content, 'revision 2');
    assert.equal(active().isDirty, true);
    assert.equal(active().savedAt, undefined);
    assert.equal(nextExitTab(state().tabs, new Map(), true).id, id);
    const saved = await docs.save(active());
    assert.equal(saved.id, id);
    assert.equal(disk.get(target), 'revision 2');
    assert.equal(active().isDirty, false);
    assert.ok(active().savedAt);
    state().updateContent(id, 'revision 3');
    assert.equal(active().savedAt, undefined);
  });
}

test('queued write observes the preceding commit while the user switches tabs', async () => {
  const id = open();
  const docs = createDocumentSaver(io);
  state().updateContent(id, 'one');
  const first = docs.save(active());
  state().updateContent(id, 'two');
  const second = docs.save(active());
  open('/other');
  assert.equal(await first, undefined);
  assert.equal((await second).id, id);
  assert.equal(disk.get('/a'), 'two');
  assert.equal(active().savedAt, undefined);
  assert.equal(state().tabs[0].isDirty, false);
});

test('a queued save follows a rename before the UI has applied the new path', async () => {
  const id = open();
  const docs = createDocumentSaver(io);
  state().updateContent(id, 'renamed');
  const unblock = gate();
  const rename = pathMutationCoordinator.rename('/a', '/b', async () => {
    await unblock.wait;
    disk.set('/b', disk.get('/a'));
    disk.delete('/a');
    return '/b';
  }).then(path => state().renameOpenPaths('/a', path, false));
  const saving = docs.save(active());
  unblock.release();
  await Promise.all([rename, saving]);
  assert.equal(disk.has('/a'), false);
  assert.equal(disk.get('/b'), 'renamed');
  assert.equal(active().path, '/b');
  assert.equal(active().isDirty, false);
});

test('external change blocks save, including Save As to the same Windows path', async () => {
  const path = 'C:\\work\\a.txt';
  const id = open(path);
  const docs = createDocumentSaver(io);
  state().updateContent(id, 'mine');
  disk.set(path, 'theirs');
  await assert.rejects(docs.save(active()), /外部修改/);
  disk.set('C:/work/a.txt', 'theirs');
  await assert.rejects(docs.save(active(), { kind: 'saveAs', path: 'C:/work/a.txt' }), /外部修改/);
  assert.equal(active().content, 'mine');
  assert.equal(active().isDirty, true);
  assert.equal(active().saveError, '外部修改');
  assert.equal(active().savedAt, undefined);
  const copy = 'C:\\work\\copy.txt';
  await docs.save(active(), { kind: 'saveAs', path: copy });
  assert.equal(disk.get(path), 'theirs');
  assert.equal(disk.get(copy), 'mine');
  assert.equal(active().path, copy);
  assert.equal(active().saveError, undefined);
});

test('Save As must not overwrite a different open buffer or change the original path on error', async () => {
  const docs = createDocumentSaver(io);
  open('D:/Work/draft.txt');
  const id = open('/source');
  state().updateContent(id, 'mine');
  await assert.rejects(docs.save(active(), { kind: 'saveAs', path: 'd:\\work\\DRAFT.txt' }), /其他标签/);
  assert.equal(active().path, '/source');
  assert.equal(active().isDirty, true);
  assert.equal(disk.get('D:/Work/draft.txt'), 'base');
});

test('per-document deadlines survive tab switches and cursor moves; deleted and closed tabs never write', async () => {
  const a = open();
  const b = open('/b');
  const c = open('/c');
  const d = open('/d');
  const docs = createDocumentSaver(io);
  const writes = [];
  const scheduler = createAutoSaveScheduler(tab => writes.push(docs.save(tab)));
  const sync = () => scheduler.sync(state().tabs, 20);
  state().setActiveTab(a);
  state().updateContent(a, 'new A');
  sync();
  state().setActiveTab(b);
  assert.equal(active().savedAt, undefined);
  state().updateContent(b, 'older B');
  state().updateContent(c, 'removed');
  state().updateContent(d, 'closed');
  sync();
  state().updateCursor(a, 3, 1);
  state().updateContent(b, 'new B');
  sync();
  state().closeTab(d);
  state().setMissingFiles([{ id: c, isMissing: true }]);
  disk.delete('/c');
  await new Promise(resolve => setTimeout(resolve, 50));
  await Promise.all(writes);
  assert.equal(writes.length, 2);
  assert.deepEqual([...disk.entries()], [['/a', 'new A'], ['/b', 'new B'], ['/d', 'base']]);
  assert.equal(state().tabs[2].isDirty, true);
  scheduler.clear();
});

test('disabled autosave and failure suppression cancel timers even after unrelated state changes', async () => {
  const id = open();
  const attempted = [];
  const scheduler = createAutoSaveScheduler(tab => attempted.push(tab));
  state().updateContent(id, 'mine');
  scheduler.sync(state().tabs, 10);
  scheduler.sync(state().tabs, 0);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(attempted, []);
  scheduler.sync(state().tabs, 10);
  state().setSaveError(id, 'disk full');
  scheduler.sync(state().tabs, 10);
  state().updateCursor(id, 2, 1);
  scheduler.sync(state().tabs, 10);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(attempted, []);
  scheduler.clear();
});

test('quit protects every dirty document, keeps recoverable scratch text and scopes discard to one revision', () => {
  const a = open();
  state().updateContent(a, 'new A');
  const b = open('/b');
  state().updateContent(b, 'new B');
  const scratch = open(null, 'scratch');
  assert.equal(saveSession(state()), true);
  assert.deepEqual(session.tabs.map(t => t.content), [undefined, undefined, 'scratch']);
  assert.ok(!JSON.stringify(session).includes('diskContent'));
  const discarded = new Map();
  const next = () => nextExitTab(state().tabs, discarded, true);
  assert.equal(next().id, a);
  discarded.set(a, next());
  assert.equal(next().id, b);
  discarded.set(b, next());
  assert.equal(next(), undefined);
  assert.equal(nextExitTab(state().tabs, discarded, false).id, scratch);
  state().updateContent(a, 'another edit');
  assert.equal(next().id, a);
  assert.equal(state().tabs.length, 3);
});

test('session storage quota failure never treats a scratch buffer as safely persisted', () => {
  const id = open(null, 'scratch');
  const set = storage.setItem;
  storage.setItem = () => { throw Error('quota'); };
  try {
    const persisted = saveSession(state());
    assert.equal(persisted, false);
    assert.equal(nextExitTab(state().tabs, new Map(), persisted).id, id);
  } finally { storage.setItem = set; }
});
