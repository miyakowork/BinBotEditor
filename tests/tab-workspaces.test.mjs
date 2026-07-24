import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
};

const { saveSession, useEditorStore } = await import('../src/store/editorStore.ts');

function resetTabs() {
  storage.clear();
  useEditorStore.setState({
    tabs: [],
    activeTabId: null,
    activeWorkspace: 'files',
    activeFileTabId: null,
    activeToolTabId: null,
  });
}

function addFile(name) {
  useEditorStore.getState().addTab({
    name,
    path: `/${name}`,
    content: '',
    language: 'plaintext',
  });
  return useEditorStore.getState().activeTabId;
}

test('each workspace remembers its own active tab', () => {
  resetTabs();
  const firstFileId = addFile('first.txt');
  const secondFileId = addFile('second.txt');
  const firstToolId = useEditorStore.getState().addToolTab();
  const secondToolId = useEditorStore.getState().addToolTab();

  useEditorStore.getState().setActiveTab(firstFileId);
  useEditorStore.getState().setActiveTab(firstToolId);

  useEditorStore.getState().setActiveWorkspace('files');
  assert.equal(useEditorStore.getState().activeTabId, firstFileId);
  assert.equal(useEditorStore.getState().activeFileTabId, firstFileId);

  useEditorStore.getState().setActiveWorkspace('tools');
  assert.equal(useEditorStore.getState().activeTabId, firstToolId);
  assert.equal(useEditorStore.getState().activeToolTabId, firstToolId);
  assert.notEqual(secondFileId, firstFileId);
  assert.notEqual(secondToolId, firstToolId);
});

test('closing the last tool keeps the empty tool workspace isolated from file tabs', () => {
  resetTabs();
  const fileId = addFile('notes.txt');
  const toolId = useEditorStore.getState().addToolTab();

  useEditorStore.getState().closeTab(toolId);
  const state = useEditorStore.getState();

  assert.equal(state.activeWorkspace, 'tools');
  assert.equal(state.activeTabId, null);
  assert.equal(state.activeToolTabId, null);
  assert.equal(state.activeFileTabId, fileId);
  assert.deepEqual(state.tabs.map((tab) => tab.id), [fileId]);
});

test('reordering is workspace-scoped and cross-workspace drops are ignored', () => {
  resetTabs();
  const firstFileId = addFile('one.txt');
  const secondFileId = addFile('two.txt');
  const firstToolId = useEditorStore.getState().addToolTab();
  const secondToolId = useEditorStore.getState().addToolTab();

  useEditorStore.getState().reorderTab(secondToolId, firstToolId, 'before');
  assert.deepEqual(
    useEditorStore.getState().tabs.map((tab) => tab.id),
    [firstFileId, secondFileId, secondToolId, firstToolId],
  );

  const beforeCrossWorkspaceDrop = useEditorStore.getState().tabs;
  useEditorStore.getState().reorderTab(firstFileId, firstToolId, 'after');
  assert.equal(useEditorStore.getState().tabs, beforeCrossWorkspaceDrop);
});

test('session persistence remembers the last active file while tools are visible', () => {
  resetTabs();
  addFile('first.txt');
  const secondFileId = addFile('second.txt');
  useEditorStore.getState().addToolTab();

  saveSession(useEditorStore.getState());
  const session = JSON.parse(storage.get('editorSession'));

  assert.equal(useEditorStore.getState().activeWorkspace, 'tools');
  assert.equal(useEditorStore.getState().activeFileTabId, secondFileId);
  assert.equal(session.activeTabIndex, 1);
  assert.equal(session.tabs.length, 2);
});
