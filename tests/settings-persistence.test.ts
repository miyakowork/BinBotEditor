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

const { saveSession } = await import('../src/store/editorStore.ts');

async function loadIsolatedSettingsStore(caseName: string) {
  return import(`../src/store/settingsStore.ts?case=${caseName}`);
}

test('default settings omit removed features and persist normal edits', async () => {
  storage.clear();
  const { useSettingsStore } = await loadIsolatedSettingsStore('empty-default');
  const current = useSettingsStore.getState;
  assert.equal(storage.has('editorSettings'), false);
  assert.equal(Object.keys(current().settings).some((key) => key.startsWith('ai')), false);
  current().openSettings();
  assert.equal(current().isOpen, true);
  current().updateSetting('fontSize', 17);
  current().closeSettings();
  assert.equal(current().isOpen, false);
  assert.equal(JSON.parse(storage.get('editorSettings')!).fontSize, 17);
});

test('upgrading preferences drops legacy features and secrets while preserving editor settings', async () => {
  storage.clear();
  const obsolete = {
    aiAutoFilename: true,
    aiFilenameMaxChars: 4096,
    aiProviderId: 'legacy',
    aiModelByProvider: { legacy: 'retired-model' },
    maxToolTabs: 6,
    showHidden: true,
    apiKey: sentinel,
    api_key: sentinel,
    providerApiKey: sentinel,
  };
  storage.set('editorSettings', JSON.stringify({
    ...obsolete,
    fontSize: 19,
    fontFamily: 'Custom Font',
    autoSave: '5s',
    wordWrap: true,
    defaultFolder: '/work',
    shortcuts: { 'save-as': 'CmdOrCtrl+Alt+S', 'new-terminal': '' },
  }));

  const { useSettingsStore } = await loadIsolatedSettingsStore('legacy-preferences');
  const settings = useSettingsStore.getState().settings;
  const serialized = storage.get('editorSettings')!;
  assert.deepEqual(JSON.parse(serialized), settings);
  for (const key of Object.keys(obsolete)) assert.equal(key in settings, false, key);
  assert.doesNotMatch(serialized, new RegExp(sentinel));
  assert.equal(settings.fontSize, 19);
  assert.equal(settings.fontFamily, 'Custom Font');
  assert.equal(settings.autoSave, '5s');
  assert.equal(settings.wordWrap, true);
  assert.equal(settings.defaultFolder, '/work');
  assert.equal(settings.shortcuts['save-as'], 'CmdOrCtrl+Alt+S');
  assert.equal(settings.shortcuts['new-terminal'], '');
  assert.equal(settings.shortcuts['save-file'], 'CmdOrCtrl+S');
});

test('malformed or obsolete shortcut entries are not re-persisted', async () => {
  storage.clear();
  storage.set('editorSettings', JSON.stringify({
    shortcuts: { 'save-file': true, 'new-tab': 'Ctrl+T', apiKey: sentinel },
  }));
  const { useSettingsStore } = await loadIsolatedSettingsStore('legacy-shortcuts');
  const settings = useSettingsStore.getState().settings;
  assert.equal(settings.shortcuts['save-file'], 'CmdOrCtrl+S');
  assert.equal(settings.shortcuts['new-tab'], 'Ctrl+T');
  assert.equal('apiKey' in settings.shortcuts, false);
  assert.deepEqual(JSON.parse(storage.get('editorSettings')!), settings);
});

test('clean preferences are not re-persisted at startup', async () => {
  storage.clear();
  const serialized = JSON.stringify({ fontSize: 17, shortcuts: { 'new-tab': 'Ctrl+T' } });
  storage.set('editorSettings', serialized);
  const { useSettingsStore } = await loadIsolatedSettingsStore('clean-preferences');
  assert.equal(useSettingsStore.getState().settings.fontSize, 17);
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
