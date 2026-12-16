import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
});

const { useEditorStore } = await import('../src/store/editorStore.ts');
const state = useEditorStore.getState;
const session = () => JSON.parse(storage.get('editorSession'));

test.beforeEach(() => {
  storage.clear();
  useEditorStore.setState(useEditorStore.getInitialState(), true);
});

function addFile(name, path = '/' + name) {
  state().addTab({ name, path, content: name, language: 'plaintext' });
  return state().activeTabId;
}

test('one file list keeps its active tab when reordered or a background tab closes', () => {
  const a = addFile('a.txt');
  const b = addFile('b.txt');
  const c = addFile('c.txt');
  state().setActiveTab(b);
  state().reorderTab(c, a, 'before');
  assert.deepEqual(state().tabs.map(t => t.id), [c, a, b]);
  assert.equal(session().activeTabIndex, 2);
  state().closeTab(a);
  assert.equal(state().getActiveTab().id, b);
  assert.equal(session().activeTabIndex, 1);
});

test('closing the active file selects its right neighbor, then left, then the welcome screen', () => {
  const a = addFile('a.txt');
  const b = addFile('b.txt');
  const c = addFile('c.txt');
  state().setActiveTab(b);
  state().closeTab(b);
  assert.equal(state().activeTabId, c);
  state().closeTab(c);
  assert.equal(state().activeTabId, a);
  state().closeTab(a);
  assert.equal(state().activeTabId, null);
  assert.equal(state().getActiveTab(), undefined);
  assert.deepEqual(session(), { tabs: [], activeTabIndex: -1, folderPath: null });
});

test('reopening a file activates its buffer and preserves unsaved edits', () => {
  const a = addFile('a.txt');
  state().updateContent(a, 'local edits');
  addFile('b.txt');
  assert.equal(addFile('a.txt'), a);
  assert.equal(state().tabs.length, 2);
  assert.equal(state().getActiveTab().content, 'local edits');
  assert.equal(state().getActiveTab().isDirty, true);
});

test('restoring the active file first keeps the old session order, cursor and scratch text', () => {
  const draft = { name: '未命名', path: null, language: 'plaintext', content: 'draft', cursorLine: 1, cursorCol: 4 };
  const file = { name: 'b.txt', path: '/b.txt', language: 'plaintext', cursorLine: 2, cursorCol: 3 };
  state().insertRestoredTab(1, { ...file, content: 'read from disk' }, true);
  state().insertRestoredTab(0, draft, false);
  state().openFolder('/project', []);
  assert.equal(state().getActiveTab().path, file.path);
  assert.deepEqual(session(), { tabs: [draft, file], activeTabIndex: 1, folderPath: '/project' });
});
