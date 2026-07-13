import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../../src/store/editorStore.ts', import.meta.url), 'utf8');

test('App loads the catalog once at startup and Settings does not issue a second load', () => {
  const settingsSource = readFileSync(new URL('../../src/components/Settings.tsx', import.meta.url), 'utf8');
  assert.equal((appSource.match(/useAiCatalogStore\.getState\(\)\.load\(\)/g) ?? []).length, 1);
  assert.doesNotMatch(settingsSource, /useAiCatalogStore\(\(s\) => s\.load\)|void loadCatalog\(\)/);
});

test('automatic naming skips before catalog readiness and snapshots one provider/model through key lookup', () => {
  const start = appSource.indexOf('getSettings: async () =>');
  const end = appSource.indexOf('getTab:', start);
  const body = appSource.slice(start, end);
  assert.match(body, /catalog\.status !== 'ready'[\s\S]*?configured: false[\s\S]*?isProviderConfigured/);
  assert.match(body, /const providerId = initialSettings\.aiProviderId[\s\S]*?const modelId = initialSettings\.aiModelByProvider\[providerId\][\s\S]*?await isProviderConfigured\(providerId\)/);
  assert.match(body, /providerId,[\s\S]*?modelId,[\s\S]*?maxChars:/);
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

test('App routes real file creation through the shared disk mutation singleton', () => {
  assert.match(appSource, /await pathMutationCoordinator\.create\(path, \(currentPath\) => createFile\(currentPath, content\)\)/);
});
