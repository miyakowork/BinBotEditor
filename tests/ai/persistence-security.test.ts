import assert from 'node:assert/strict';
import test from 'node:test';

const sentinel = 'sentinel-account-service-api-key-diagnostic';
const storage = new Map<string, string>();

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  },
});

const { saveSession } = await import('../../src/store/editorStore.ts');

async function loadIsolatedSettingsStore(caseName: string) {
  return import(`../../src/store/settingsStore.ts?case=${caseName}`);
}

test('real settings store initializes automatic naming off and persists later updates', async () => {
  storage.clear();
  const { useSettingsStore } = await loadIsolatedSettingsStore('empty-default');

  assert.equal(useSettingsStore.getState().settings.aiAutoFilename, false);
  assert.equal(storage.has('editorSettings'), false);

  useSettingsStore.getState().updateSetting('aiAutoFilename', true);
  assert.equal(JSON.parse(storage.get('editorSettings')!).aiAutoFilename, true);
});

test('real settings load immediately scrubs every legacy secret spelling at rest', async () => {
  for (const secretField of ['apiKey', 'api_key']) {
    storage.clear();
    storage.set('editorSettings', JSON.stringify({
      aiAutoFilename: true,
      aiFilenameMaxChars: 2048,
      fontSize: 19,
      [secretField]: sentinel,
    }));

    const { useSettingsStore } = await loadIsolatedSettingsStore(`legacy-${secretField}`);
    const loaded = useSettingsStore.getState().settings as Record<string, unknown>;
    assert.equal(loaded.aiAutoFilename, true);
    assert.equal(loaded.aiFilenameMaxChars, 2048);
    assert.equal(loaded.fontSize, 19);
    assert.equal(loaded[secretField], undefined);

    const serialized = storage.get('editorSettings')!;
    assert.equal(JSON.parse(serialized).aiAutoFilename, true);
    assert.equal(JSON.parse(serialized).fontSize, 19);
    assert.doesNotMatch(serialized, /apiKey|api_key/);
    assert.doesNotMatch(serialized, new RegExp(sentinel));
  }
});

test('only literal true enables automatic filename generation and unsafe values migrate immediately', async () => {
  for (const [index, value] of ['false', null, 1, 0, {}, []].entries()) {
    storage.clear();
    storage.set('editorSettings', JSON.stringify({ aiAutoFilename: value }));
    const { useSettingsStore } = await loadIsolatedSettingsStore(`unsafe-auto-${index}`);
    assert.equal(useSettingsStore.getState().settings.aiAutoFilename, false);
    assert.equal(JSON.parse(storage.get('editorSettings')!).aiAutoFilename, false);
  }
});

test('settings bootstrap accepts only string provider and model IDs without introducing secrets', async () => {
  storage.clear();
  storage.set('editorSettings', JSON.stringify({
    aiProviderId: 42,
    aiModelByProvider: {
      deepseek: 42,
      qwen: 'qwen3.7-plus',
      '': 'malformed-provider-key',
    },
    providerApiKey: sentinel,
  }));

  const { useSettingsStore } = await loadIsolatedSettingsStore('unsafe-provider-model-ids');
  const loaded = useSettingsStore.getState().settings as unknown as Record<string, unknown>;
  assert.equal(loaded.aiProviderId, 'deepseek');
  assert.deepEqual(loaded.aiModelByProvider, {
    deepseek: 'deepseek-v4-flash',
    qwen: 'qwen3.7-plus',
  });
  assert.equal(loaded.providerApiKey, undefined);

  const serialized = storage.get('editorSettings')!;
  assert.doesNotMatch(serialized, /apiKey|api_key/i);
  assert.doesNotMatch(serialized, new RegExp(sentinel));
});

test('settings bootstrap does not persist when model selections only differ in key order', async () => {
  storage.clear();
  const serialized = JSON.stringify({
    aiProviderId: 'deepseek',
    aiModelByProvider: {
      qwen: 'qwen3.6-flash',
      deepseek: 'deepseek-v4-flash',
    },
    aiAutoFilename: false,
  });
  storage.set('editorSettings', serialized);

  const { useSettingsStore } = await loadIsolatedSettingsStore('selection-key-order');
  assert.deepEqual(useSettingsStore.getState().settings.aiModelByProvider, {
    deepseek: 'deepseek-v4-flash',
    qwen: 'qwen3.6-flash',
  });
  assert.equal(storage.get('editorSettings'), serialized);
});

test('real editor saveSession persists only the session projection without secrets', () => {
  saveSession({
    tabs: [{
      id: 'tab-1', name: 'untitled.ts', path: null, language: 'typescript',
      content: 'export const value = 1', cursorLine: 1, cursorCol: 1,
      isDirty: true, isMissing: false, apiKey: sentinel,
    }],
    activeTabId: 'tab-1', folderPath: '/work', apiKey: sentinel,
  } as never);

  const serialized = storage.get('editorSession')!;
  assert.deepEqual(Object.keys(JSON.parse(serialized)).sort(), ['activeTabIndex', 'folderPath', 'tabs']);
  assert.doesNotMatch(serialized, /apiKey|api_key/);
  assert.doesNotMatch(serialized, new RegExp(sentinel));
});

test('loading older preferences drops removed fields and preserves editor preferences', async () => {
  storage.clear();
  storage.set('editorSettings', JSON.stringify({
    aiProviderId: 'deepseek',
    aiModelByProvider: { deepseek: 'deepseek-v4-flash', qwen: 'qwen3.6-flash' },
    aiAutoFilename: true,
    fontSize: 19,
    maxToolTabs: 6,
    showHidden: true,
  }));
  const { useSettingsStore } = await loadIsolatedSettingsStore('without-tool-tabs');
  for (const settings of [useSettingsStore.getState().settings, JSON.parse(storage.get('editorSettings')!)]) {
    assert.equal('maxToolTabs' in settings, false);
    assert.equal('showHidden' in settings, false);
    assert.equal(settings.fontSize, 19);
    assert.equal(settings.aiAutoFilename, true);
  }
});
