import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../../src/store/editorStore.ts', import.meta.url), 'utf8');

const saver = readFileSync(new URL('../../src/utils/documentSave.ts', import.meta.url), 'utf8');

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
  assert.match(appSource, /nameAfterSave\(await documents\.save\(tab\)\)/);
  assert.match(appSource, /if \(!saved \|\| exiting\.current [^;]+return;[\s\S]*?afterSuccessfulSave/);
  assert.match(saver, /saved && !saved\.isDirty && saved\.content === tab\.content/);
});

test('Save As derives a Windows basename that can trigger automatic naming', () => {
  const start = storeSource.lastIndexOf('markSaved:');
  const end = storeSource.indexOf('updateCursor:', start);
  const body = storeSource.slice(start, end);
  assert.match(body, /path\.split\(\/\[\\\\\/\]\//);
});

test('App routes existing writes and first-time creation through the shared disk mutation singleton', () => {
  assert.match(appSource, /const documents = createDocumentSaver/);
  assert.match(saver, /pathMutationCoordinator\.write\(path, tab\.content, target => commit\(target\)\)/);
  assert.match(saver, /pathMutationCoordinator\.write\(path, tab\.content, target => commit\(target, expected\)\)/);
  assert.match(saver, /pathMutationCoordinator\.create\(path, target => commit\(target\)\)/);
});
