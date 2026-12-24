import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const fileOpsSource = readFileSync(new URL('../src/utils/fileOps.ts', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../src/store/editorStore.ts', import.meta.url), 'utf8');
const tabBarSource = readFileSync(new URL('../src/components/TabBar.tsx', import.meta.url), 'utf8');
const statusBarSource = readFileSync(new URL('../src/components/StatusBar.tsx', import.meta.url), 'utf8');
const typesSource = readFileSync(new URL('../src/types.ts', import.meta.url), 'utf8');
const commandsSource = readFileSync(new URL('../src-tauri/src/commands.rs', import.meta.url), 'utf8');
const tauriSource = readFileSync(new URL('../src-tauri/src/lib.rs', import.meta.url), 'utf8');

test('focused app checks every open file path and records missing files', () => {
  assert.doesNotMatch(fileOpsSource, /from '@tauri-apps\/plugin-fs'/);
  assert.match(fileOpsSource, /export async function fileExists\(path: string\): Promise<boolean>/);
  assert.match(fileOpsSource, /invoke<boolean>\('file_exists', \{ path \}\)/);
  assert.match(commandsSource, /pub fn file_exists\(path: String\) -> Result<bool, String>/);
  assert.match(tauriSource, /commands::file_exists/);
  assert.match(appSource, /window\.addEventListener\('focus', handleFocus\)/);
  assert.match(appSource, /window\.removeEventListener\('focus', handleFocus\)/);
  assert.match(appSource, /currentTabs\.filter\(\(tab\) => Boolean\(tab\.path\)\)/);
  assert.match(appSource, /fileExists\(tab\.path!\)/);
  assert.match(appSource, /const fileResults = results\.filter\(/);
  assert.match(appSource, /setMissingFiles\(fileResults\)/);
});

test('tabs track missing state and successful saves clear it', () => {
  assert.match(typesSource, /isMissing: boolean/);
  assert.match(storeSource, /isMissing: false/);
  assert.match(storeSource, /setMissingFiles:/);
  assert.match(storeSource, /markSaved:[\s\S]*?isMissing: false/);
});

test('auto-save does not recreate a file that was deleted externally', () => {
  const scheduler = readFileSync(new URL('../src/utils/documentSave.ts', import.meta.url), 'utf8');
  assert.match(scheduler, /!tab\.isDirty \|\| !tab\.path \|\| tab\.isMissing/);
  assert.match(scheduler, /current\?\.isDirty && !current\.isMissing/);
});

test('missing files are visibly marked without closing their tabs', () => {
  assert.match(tabBarSource, /tab\.isMissing/);
  assert.match(tabBarSource, /文件已删除/);
  assert.match(statusBarSource, /activeTab\.isMissing/);
  assert.match(statusBarSource, /文件已删除/);
  assert.doesNotMatch(appSource, /isMissing[\s\S]{0,120}closeTab/);
});
