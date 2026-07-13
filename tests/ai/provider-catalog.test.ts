import assert from 'node:assert/strict';
import test from 'node:test';

import type { AiProviderDescriptor } from '../../src/ai/types.ts';

const storage = new Map<string, string>();
let storageWrites = 0;

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageWrites += 1;
      storage.set(key, value);
    },
  },
});

const catalog: AiProviderDescriptor[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek catalog name sentinel',
    defaultModelId: 'deepseek-v4-flash',
    models: [
      { id: 'deepseek-v4-flash', name: 'DeepSeek Flash catalog name sentinel' },
      { id: 'deepseek-v4-pro', name: 'DeepSeek Pro catalog name sentinel' },
    ],
  },
  {
    id: 'qwen',
    name: 'Qwen catalog name sentinel',
    defaultModelId: 'qwen3.6-flash',
    models: [
      { id: 'qwen3.6-flash', name: 'Qwen Flash catalog name sentinel' },
      { id: 'qwen3.7-plus', name: 'Qwen Plus catalog name sentinel' },
      { id: 'qwen3.7-max', name: 'Qwen Max catalog name sentinel' },
    ],
  },
];

storage.clear();
const { useSettingsStore } = await import('../../src/store/settingsStore.ts');
const { createAiCatalogStore } = await import('../../src/ai/catalogStore.ts');

test('real settings store bootstraps safe provider and per-provider model defaults', () => {
  const settings = useSettingsStore.getState().settings;

  assert.equal(settings.aiProviderId, 'deepseek');
  assert.deepEqual(settings.aiModelByProvider, {
    deepseek: 'deepseek-v4-flash',
    qwen: 'qwen3.6-flash',
  });
  assert.equal(storage.has('editorSettings'), false);
});

test('catalog load reconciles unknown selections and persists only safe IDs', async () => {
  useSettingsStore.getState().setAiProvider('removed-provider');
  useSettingsStore.getState().setAiModel('deepseek', 'removed-model');
  useSettingsStore.getState().setAiModel('qwen', 'qwen3.7-max');
  const writesBeforeLoad = storageWrites;

  let loads = 0;
  const store = createAiCatalogStore(async () => {
    loads += 1;
    return catalog;
  });
  await store.getState().load();

  assert.equal(loads, 1);
  assert.equal(store.getState().status, 'ready');
  assert.equal(store.getState().errorCode, undefined);
  assert.deepEqual(store.getState().providers, catalog);
  assert.equal(store.getState().getProvider('qwen')?.name, 'Qwen catalog name sentinel');
  assert.equal(store.getState().getModel('qwen', 'qwen3.7-max')?.id, 'qwen3.7-max');
  assert.equal(store.getState().getProvider('removed-provider'), undefined);

  assert.equal(useSettingsStore.getState().settings.aiProviderId, 'deepseek');
  assert.deepEqual(useSettingsStore.getState().settings.aiModelByProvider, {
    deepseek: 'deepseek-v4-flash',
    qwen: 'qwen3.7-max',
  });
  assert.equal(storageWrites, writesBeforeLoad + 1);

  const serialized = storage.get('editorSettings')!;
  assert.doesNotMatch(serialized, /catalog name sentinel|providers|models/);
  assert.doesNotMatch(serialized, /apiKey|api_key/);

  const writesBeforeSecondLoad = storageWrites;
  await store.getState().load();
  assert.equal(loads, 1);
  assert.equal(storageWrites, writesBeforeSecondLoad);
});

test('catalog load deduplicates concurrent requests', async () => {
  let loads = 0;
  let resolveCatalog!: (value: AiProviderDescriptor[]) => void;
  const store = createAiCatalogStore(() => {
    loads += 1;
    return new Promise((resolve) => { resolveCatalog = resolve; });
  });

  const first = store.getState().load();
  const second = store.getState().load();

  assert.equal(store.getState().status, 'loading');
  assert.equal(first, second);

  await Promise.resolve();
  assert.equal(loads, 1);

  resolveCatalog(catalog);
  await Promise.all([first, second]);
  assert.equal(store.getState().status, 'ready');
});

test('catalog load captures a synchronous loader throw and can retry', async () => {
  let loads = 0;
  const store = createAiCatalogStore(() => {
    loads += 1;
    if (loads === 1) throw new Error('synchronous catalog failure');
    return Promise.resolve(catalog);
  });

  await store.getState().load();
  assert.equal(store.getState().status, 'error');
  assert.equal(store.getState().errorCode, 'catalog_unavailable');
  assert.deepEqual(store.getState().providers, []);

  await store.getState().load();
  assert.equal(loads, 2);
  assert.equal(store.getState().status, 'ready');
});

test('catalog load rejects empty and malformed or duplicate IDs', async (t) => {
  const invalidCatalogs: Array<[string, unknown]> = [
    ['empty catalog', []],
    ['non-string provider ID', [{ ...catalog[0], id: 42 }]],
    ['empty provider ID', [{ ...catalog[0], id: '' }]],
    ['duplicate provider ID', [catalog[0], { ...catalog[1], id: 'deepseek' }]],
    ['non-string model ID', [{ ...catalog[0], models: [{ id: 42, name: 'bad' }] }]],
    ['empty model ID', [{ ...catalog[0], models: [{ id: '', name: 'bad' }] }]],
    ['duplicate model ID', [{
      ...catalog[0],
      models: [catalog[0].models[0], { ...catalog[0].models[1], id: 'deepseek-v4-flash' }],
    }]],
    ['missing default model', [{ ...catalog[0], defaultModelId: 'not-in-models' }]],
  ];

  for (const [name, fixture] of invalidCatalogs) {
    await t.test(name, async () => {
      const store = createAiCatalogStore(async () => fixture as AiProviderDescriptor[]);
      await store.getState().load();

      assert.equal(store.getState().status, 'error');
      assert.equal(store.getState().errorCode, 'catalog_unavailable');
      assert.deepEqual(store.getState().providers, []);
    });
  }
});

test('reconciliation prefers DeepSeek then the first available descriptor', () => {
  useSettingsStore.getState().setAiProvider('removed-provider');
  useSettingsStore.getState().reconcileAiSelection([catalog[1]]);
  assert.equal(useSettingsStore.getState().settings.aiProviderId, 'qwen');

  useSettingsStore.getState().setAiProvider('removed-provider');
  useSettingsStore.getState().reconcileAiSelection(catalog);
  assert.equal(useSettingsStore.getState().settings.aiProviderId, 'deepseek');
});
