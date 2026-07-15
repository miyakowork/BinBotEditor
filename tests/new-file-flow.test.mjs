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
  assert.doesNotMatch(newFileHandler, /setPendingNewFileSave|prepareDefaultFolder|createFile/);
});

test('first save of an untitled tab opens the app NewFileDialog instead of the system save dialog', () => {
  const saveFileHandler = appSource.match(
    /const handleSaveFile = async \(\) => \{[\s\S]*?\n  \};/,
  )?.[0] ?? '';

  assert.match(
    saveFileHandler,
    /const defaultDir = useEditorStore\.getState\(\)\.folderPath \?\? await prepareDefaultFolder\(\);[\s\S]*?setPendingNewFileSave\(\{ tabId: tab\.id, defaultDir \}\)/,
  );
  assert.doesNotMatch(saveFileHandler, /handleSaveAs|pickFileToSave/);
  assert.match(appSource, /import NewFileDialog from '\.\/components\/NewFileDialog';/);
  assert.match(
    appSource,
    /pendingNewFileSave && pendingNewFileSaveTab && \([\s\S]*?<NewFileDialog[\s\S]*?onConfirm=\{handleNewFileSaveConfirm\}/,
  );
  assert.match(
    appSource,
    /const handleNewFileSaveConfirm = async[\s\S]*?pathMutationCoordinator\.create\(path, \(currentPath\) => createFile\(currentPath, tab\.content\)\)[\s\S]*?markSaved\(tab\.id, path\)/,
  );
});
