import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../../src/store/editorStore.ts', import.meta.url), 'utf8');

test('App loads the catalog once at startup and Settings only exposes a manual retry', () => {
  const settingsSource = readFileSync(new URL('../../src/components/Settings.tsx', import.meta.url), 'utf8');
  assert.equal((appSource.match(/useAiCatalogStore\.getState\(\)\.load\(\)/g) ?? []).length, 1);
  assert.equal((settingsSource.match(/void loadAiCatalog\(\)/g) ?? []).length, 1);
  assert.match(settingsSource, /onClick=\{\(\) => void loadAiCatalog\(\)\}/);
  assert.doesNotMatch(settingsSource, /useEffect\(\(\) => \{\s*void loadAiCatalog\(\)/);
});

test('automatic naming snapshots catalog-gated provider/model settings without a passive Provider Key lookup', () => {
  const start = appSource.indexOf('getSettings: () =>');
  const end = appSource.indexOf('getTab:', start);
  const body = appSource.slice(start, end);
  assert.match(body, /const providerId = settings\.aiProviderId[\s\S]*?const modelId = settings\.aiModelByProvider\[providerId\]/);
  assert.match(body, /enabled: catalog\.status === 'ready' && settings\.aiAutoFilename/);
  assert.match(body, /providerId,[\s\S]*?modelId,[\s\S]*?maxChars:/);
  assert.doesNotMatch(appSource, /isProviderConfigured/);
  assert.match(appSource, /isSelectionCurrent:[\s\S]*?aiProviderId === providerId[\s\S]*?aiModelByProvider\[providerId\] === modelId/);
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

test('App routes existing writes and first-time creation through the shared disk mutation singleton', () => {
  assert.match(appSource, /await pathMutationCoordinator\.write\(tab\.path, tab\.content, saveFile\)/);
  assert.match(appSource, /await pathMutationCoordinator\.write\(path, tab\.content, saveFile\)/);
  assert.match(
    appSource,
    /await pathMutationCoordinator\.create\(path, \(currentPath\) => createFile\(currentPath, tab\.content\)\)/,
  );
});
