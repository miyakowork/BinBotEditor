import assert from 'node:assert/strict';
import test from 'node:test';

import type { FileTab, Tab } from '../src/types.ts';
import { createToolTab, updateToolTab } from '../src/tools/toolTabs.ts';

function fileTab(id: string): FileTab {
  return {
    kind: 'file',
    id,
    name: `${id}.txt`,
    path: `/${id}.txt`,
    content: '',
    language: 'plaintext',
    isDirty: false,
    isMissing: false,
    cursorLine: 1,
    cursorCol: 1,
  };
}

test('tool tabs use the lowest available positive display number', () => {
  const first = createToolTab([]);
  const third = { ...createToolTab([]), id: 'tool-3', toolNumber: 3, name: '常用工具 3' };
  const second = createToolTab([fileTab('file'), first, third]);

  assert.equal(first.toolNumber, 1);
  assert.equal(first.name, '常用工具 1');
  assert.equal(second.toolNumber, 2);
  assert.equal(second.name, '常用工具 2');
});

test('each tool tab receives independent blank in-memory state', () => {
  const first = createToolTab([]);
  const second = createToolTab([first]);

  assert.notEqual(first.state, second.state);
  assert.deepEqual(first.state, {
    activeTool: 'time',
    timeInput: '',
    curlInput: '',
    http: {
      draft: {
        method: 'GET',
        url: '',
        query: [],
        headers: [],
        bodyKind: 'none',
        body: '',
        followRedirects: true,
      },
      curlInput: '',
      importOpen: false,
      status: 'idle',
      requestId: 0,
      error: '',
      response: null,
    },
    crypto: {
      workspace: 'encoding',
      transformDirection: 'encode',
      encoding: 'base64',
      digestAlgorithm: 'SHA-256',
      aesDirection: 'encrypt',
      input: '',
      password: '',
      output: '',
      status: 'idle',
      requestId: 0,
      error: '',
    },
    translationInput: '',
    translationOutput: '',
    translationSourceLanguage: '',
    translationTargetLanguage: 'en',
  });
});

test('tool-state updates affect only the selected tool tab', () => {
  const first = createToolTab([]);
  const second = createToolTab([first]);
  const tabs: Tab[] = [fileTab('file'), first, second];

  const updated = updateToolTab(tabs, second.id, {
    activeTool: 'curl',
    curlInput: 'curl https://example.test',
  });

  assert.notEqual(updated, tabs);
  assert.equal(updated[1], first);
  assert.equal(updated[0], tabs[0]);
  assert.equal(updated[2].kind, 'tools');
  if (updated[2].kind === 'tools') {
    assert.equal(updated[2].state.activeTool, 'curl');
    assert.equal(updated[2].state.curlInput, 'curl https://example.test');
  }
});

test('unknown or file ids are no-op tool-state updates', () => {
  const tool = createToolTab([]);
  const tabs: Tab[] = [fileTab('file'), tool];
  assert.equal(updateToolTab(tabs, 'missing', { curlInput: 'secret' }), tabs);
  assert.equal(updateToolTab(tabs, 'file', { curlInput: 'secret' }), tabs);
});
