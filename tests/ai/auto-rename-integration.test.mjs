import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../../src/store/editorStore.ts', import.meta.url), 'utf8');

test('automatic naming skips key lookup when disabled and rereads settings after lookup', () => {
  const start = appSource.indexOf('getSettings: async () =>');
  const end = appSource.indexOf('getTab:', start);
  const body = appSource.slice(start, end);
  assert.match(body, /aiAutoFilename[\s\S]*?if \(!aiAutoFilename\)[\s\S]*?isProviderConfigured/);
  assert.match(body, /await isProviderConfigured[\s\S]*?useSettingsStore\.getState\(\)\.settings[\s\S]*?enabled: settings\.aiAutoFilename[\s\S]*?maxChars: settings\.aiFilenameMaxChars/);
});

test('auto-save marks and names only the exact tab content and path written to disk', () => {
  const start = appSource.indexOf('// 自动保存：');
  const end = appSource.indexOf('// ---- Menu action handlers ----', start);
  const body = appSource.slice(start, end);
  assert.match(body, /await pathMutationCoordinator\.write\(t\.path, t\.content, saveFile\)[\s\S]*?useEditorStore\.getState\(\)\.tabs\.find[\s\S]*?current\.path !== t\.path[\s\S]*?current\.content !== t\.content[\s\S]*?markSaved\(t\.id\)[\s\S]*?afterSuccessfulSave/);
});

test('Save As derives a Windows basename that can trigger automatic naming', () => {
  const start = storeSource.lastIndexOf('markSaved:');
  const end = storeSource.indexOf('updateCursor:', start);
  const body = storeSource.slice(start, end);
  assert.match(body, /path\.split\(\/\[\\\\\/\]\//);
});

test('App routes real file creation through the shared disk mutation singleton', () => {
  assert.match(appSource, /await pathMutationCoordinator\.create\(path, \(currentPath\) => createFile\(currentPath, ''\)\)/);
});
