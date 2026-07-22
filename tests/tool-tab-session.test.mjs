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

test('editor session persists file tabs but excludes tool tabs and sensitive input', () => {
  const store = useEditorStore.getState();
  store.addTab({
    name: 'notes.txt',
    path: null,
    content: 'safe file content',
    language: 'plaintext',
  });
  const toolId = store.addToolTab();
  useEditorStore.getState().updateToolTabState(toolId, {
    activeTool: 'curl',
    curlInput: 'curl -H "Authorization: Bearer session-secret" https://example.test',
  });

  saveSession(useEditorStore.getState());
  const raw = storage.get('editorSession');
  assert.equal(typeof raw, 'string');
  assert.doesNotMatch(raw, /session-secret|curlInput|toolNumber|常用工具/);

  const session = JSON.parse(raw);
  assert.equal(session.tabs.length, 1);
  assert.equal(session.tabs[0].name, 'notes.txt');
  assert.equal(session.activeTabIndex, 0);
});
