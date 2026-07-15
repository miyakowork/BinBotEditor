import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('all explicit new-file actions open an unsaved extensionless tab without a dialog', () => {
  const newFileHandler = appSource.match(
    /const handleNewFile = [\s\S]*?\n  };/,
  )?.[0] ?? '';

  assert.match(
    newFileHandler,
    /addTab\(\{ name: '未命名', path: null, content: '', language: 'plaintext' \}\)/,
  );
  assert.doesNotMatch(newFileHandler, /setNewFileOpen|prepareDefaultFolder|createFile/);
  assert.doesNotMatch(appSource, /<NewFileDialog|import NewFileDialog/);
});

test('first save of an untitled tab opens the save dialog using the extensionless name', () => {
  assert.match(
    appSource,
    /if \(tab\.path\)[\s\S]*?else \{\s*await handleSaveAs\(\);\s*\}/,
  );
  assert.match(appSource, /pickFileToSave\(tab\.name\)/);
});
