import assert from 'node:assert/strict';
import test from 'node:test';

import { createAutoFilenameCoordinator } from '../../src/ai/autoRename.ts';
import { generateFilenameSuggestion } from '../../src/ai/generateFilename.ts';
import { createPathMutationCoordinator } from '../../src/ai/pathMutationCoordinator.ts';

type Tab = { id: string; path: string | null; name: string };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function harness(overrides: Record<string, unknown> = {}) {
  let tab: Tab | undefined = { id: 'tab-1', path: '/work/untitled.ts', name: 'untitled.ts' };
  const generated: string[] = [];
  const renamed: Array<[string, string]> = [];
  const migrated: Array<[string, string, boolean]> = [];
  const refreshed: string[] = [];
  const notices: string[] = [];
  const existing = new Set<string>();
  let selection = { providerId: 'deepseek', modelId: 'deepseek-v4-pro' };
  const dependencies = {
    getSettings: () => ({ enabled: true, ...selection, maxChars: 1024 }),
    isProviderConfigured: async () => true,
    isSelectionCurrent: (providerId: string, modelId: string) => (
      selection.providerId === providerId && selection.modelId === modelId
    ),
    getTab: (id: string) => tab?.id === id ? tab : undefined,
    generateFilenameSuggestion: async () => { generated.push('call'); return 'user-service.ts'; },
    fileExists: async (path: string) => existing.has(path),
    renamePath: async (path: string, name: string) => {
      renamed.push([path, name]);
      const next = `${path.slice(0, path.lastIndexOf('/') + 1)}${name}`;
      tab = tab ? { ...tab, path: next, name } : tab;
      return next;
    },
    renameOpenPaths: (oldPath: string, newPath: string, directory: boolean) => migrated.push([oldPath, newPath, directory]),
    getOpenedFolder: () => '/work',
    getShowHidden: () => false,
    listDirectory: async (path: string) => { refreshed.push(path); return [{ name: 'x' }]; },
    refreshFolderTree: () => {},
    notify: (message: string) => notices.push(message),
    ...overrides,
  };
  return {
    coordinator: createAutoFilenameCoordinator(dependencies as never),
    snapshot: { tabId: 'tab-1', path: '/work/untitled.ts', name: 'untitled.ts', content: 'export const x = 1', language: 'typescript' },
    generated, renamed, migrated, refreshed, notices, existing,
    setTab(next: Tab | undefined) { tab = next; },
    setSelection(providerId: string, modelId: string) { selection = { providerId, modelId }; },
  };
}

test('does nothing when disabled, unconfigured, or basename is not untitled', async () => {
  const disabled = harness({
    getSettings: () => ({ enabled: false, providerId: 'deepseek', modelId: 'deepseek-v4-pro', maxChars: 1024 }),
  });
  await disabled.coordinator.afterSuccessfulSave(disabled.snapshot);
  assert.equal(disabled.generated.length, 0);

  const unconfigured = harness({ isProviderConfigured: async () => false });
  await unconfigured.coordinator.afterSuccessfulSave(unconfigured.snapshot);
  assert.equal(unconfigured.generated.length, 0);

  const h = harness();
  await h.coordinator.afterSuccessfulSave({ ...h.snapshot, name: 'Untitled.ts' });
  assert.equal(h.generated.length, 0);
});

test('starts only after caller reports a successful save', async () => {
  const h = harness();
  assert.equal(h.generated.length, 0);
  await h.coordinator.afterSuccessfulSave(h.snapshot);
  assert.equal(h.generated.length, 1);
  assert.deepEqual(h.renamed, [['/work/untitled.ts', 'user-service.ts']]);
});

test('starts after saving an extensionless Chinese untitled file', async () => {
  const h = harness();
  h.setTab({ id: 'tab-1', path: '/work/未命名', name: '未命名' });

  await h.coordinator.afterSuccessfulSave({
    ...h.snapshot,
    path: '/work/未命名',
    name: '未命名',
    language: 'plaintext',
  });

  assert.equal(h.generated.length, 1);
  assert.deepEqual(h.renamed, [['/work/未命名', 'user-service.ts']]);
});

test('starts after saving a timestamped Chinese untitled file', async () => {
  const h = harness();
  const name = '未命名20260715211510';
  h.setTab({ id: 'tab-1', path: `/work/${name}`, name });

  await h.coordinator.afterSuccessfulSave({
    ...h.snapshot,
    path: `/work/${name}`,
    name,
    language: 'plaintext',
  });

  assert.equal(h.generated.length, 1);
  assert.deepEqual(h.renamed, [[`/work/${name}`, 'user-service.ts']]);
});

test('deduplicates concurrent saves for the same tab and path', async () => {
  const pendingConfigured = deferred<boolean>();
  const pending = deferred<string>();
  let configuredCalls = 0;
  let calls = 0;
  const h = harness({
    isProviderConfigured: () => { configuredCalls++; return pendingConfigured.promise; },
    generateFilenameSuggestion: () => { calls++; return pending.promise; },
  });
  const first = h.coordinator.afterSuccessfulSave(h.snapshot);
  const second = h.coordinator.afterSuccessfulSave(h.snapshot);
  assert.equal(configuredCalls, 1);
  pendingConfigured.resolve(true);
  await Promise.resolve();
  assert.equal(calls, 1);
  pending.resolve('user-service.ts');
  await Promise.all([first, second]);
  assert.equal(h.renamed.length, 1);
});

test('discards a response after close, path change, or manual rename', async () => {
  for (const staleTab of [
    undefined,
    { id: 'tab-1', path: '/work/other.ts', name: 'other.ts' },
    { id: 'tab-1', path: '/work/manual.ts', name: 'manual.ts' },
  ]) {
    const pending = deferred<string>();
    const h = harness({ generateFilenameSuggestion: () => pending.promise });
    const task = h.coordinator.afterSuccessfulSave(h.snapshot);
    h.setTab(staleTab);
    pending.resolve('user-service.ts');
    await task;
    assert.equal(h.renamed.length, 0);
  }
});

test('forwards the reconciled selection and discards completion after provider/model switch', async () => {
  const completion = deferred<string>();
  const generationStarted = deferred<void>();
  const generated: Array<{ providerId: string; modelId: string }> = [];
  let saveSucceeded = false;
  const h = harness({
    generateFilenameSuggestion: (input: { providerId: string; modelId: string }) => {
      generated.push(input);
      generationStarted.resolve();
      return completion.promise;
    },
  });

  const pending = Promise.resolve().then(() => {
    saveSucceeded = true;
    return h.coordinator.afterSuccessfulSave(h.snapshot);
  });
  await generationStarted.promise;
  assert.equal(generated.length, 1);
  assert.equal(generated[0].providerId, 'deepseek');
  assert.equal(generated[0].modelId, 'deepseek-v4-pro');
  h.setSelection('qwen', 'qwen3.7-plus');
  completion.resolve('stale-name.ts');
  await pending;

  assert.equal(saveSucceeded, true);
  assert.equal(h.renamed.length, 0);
});

test('discards a stale selection after deferred Provider Key lookup resolves', async () => {
  const keyLookup = deferred<boolean>();
  let lookupCalls = 0;
  const h = harness({
    getSettings: () => ({
      enabled: true,
      providerId: 'deepseek',
      modelId: 'deepseek-v4-pro',
      maxChars: 1024,
    }),
    isProviderConfigured: (providerId: string) => {
      lookupCalls += 1;
      assert.equal(providerId, 'deepseek');
      return keyLookup.promise;
    },
  });

  const pending = h.coordinator.afterSuccessfulSave(h.snapshot);
  await Promise.resolve();
  assert.equal(lookupCalls, 1);
  h.setSelection('qwen', 'qwen3.7-plus');
  keyLookup.resolve(true);
  await pending;

  assert.equal(h.generated.length, 0);
  assert.equal(h.renamed.length, 0);
  assert.equal(h.notices.length, 0);
});

test('does not notify when deferred Provider Key lookup rejects after selection switches', async () => {
  const keyLookup = deferred<boolean>();
  let lookupCalls = 0;
  const h = harness({
    getSettings: () => ({
      enabled: true,
      providerId: 'deepseek',
      modelId: 'deepseek-v4-pro',
      maxChars: 1024,
    }),
    isProviderConfigured: () => {
      lookupCalls += 1;
      return keyLookup.promise;
    },
  });

  const pending = h.coordinator.afterSuccessfulSave(h.snapshot);
  await Promise.resolve();
  assert.equal(lookupCalls, 1);
  h.setSelection('qwen', 'qwen3.7-plus');
  keyLookup.reject(new Error('stale key lookup failure'));
  await pending;

  assert.equal(h.generated.length, 0);
  assert.equal(h.renamed.length, 0);
  assert.equal(h.notices.length, 0);
});

test('discards a provider/model switch while waiting for the disk mutation queue', async () => {
  const pathMutations = createPathMutationCoordinator();
  const writeStarted = deferred<void>();
  const finishWrite = deferred<void>();
  const blocker = pathMutations.write('/work/untitled.ts', 'saved', async () => {
    writeStarted.resolve();
    await finishWrite.promise;
  });
  await writeStarted.promise;
  const h = harness({ pathMutations });
  const pending = h.coordinator.afterSuccessfulSave(h.snapshot);
  await Promise.resolve();
  h.setSelection('qwen', 'qwen3.7-plus');
  finishWrite.resolve();
  await Promise.all([blocker, pending]);
  assert.equal(h.renamed.length, 0);
});

test('uses name-2 then name-3 when targets already exist', async () => {
  const h = harness();
  h.existing.add('/work/user-service.ts');
  h.existing.add('/work/user-service-2.ts');
  await h.coordinator.afterSuccessfulSave(h.snapshot);
  assert.deepEqual(h.renamed, [['/work/untitled.ts', 'user-service-3.ts']]);
});

test('completion rejection does not reject the completed save', async () => {
  const h = harness({ generateFilenameSuggestion: async () => { throw new Error('AI down'); } });
  await assert.doesNotReject(h.coordinator.afterSuccessfulSave(h.snapshot));
  assert.equal(h.notices.length, 1);
});

test('completion JSON parsing rejection does not reject the completed save', async () => {
  const h = harness({
    generateFilenameSuggestion: (input: Parameters<typeof generateFilenameSuggestion>[0]) =>
      generateFilenameSuggestion(input, async () => ({
        content: 'invalid JSON', providerId: 'deepseek', modelId: 'fixture',
      })),
  });
  await assert.doesNotReject(h.coordinator.afterSuccessfulSave(h.snapshot));
  assert.equal(h.notices.length, 1);
});

test('target probing rejection does not reject the completed save', async () => {
  const h = harness({ fileExists: async () => { throw new Error('probe denied'); } });
  await assert.doesNotReject(h.coordinator.afterSuccessfulSave(h.snapshot));
  assert.equal(h.notices.length, 1);
  assert.equal(h.renamed.length, 0);
});

test('rename rejection does not reject the completed save', async () => {
  const h = harness({ renamePath: async () => { throw new Error('rename denied'); } });
  await assert.doesNotReject(h.coordinator.afterSuccessfulSave(h.snapshot));
  assert.equal(h.notices.length, 1);
});

test('releases the in-flight key so a later real save can retry', async () => {
  let calls = 0;
  const h = harness({
    generateFilenameSuggestion: async () => {
      calls++;
      if (calls === 1) throw new Error('temporary');
      return 'user-service.ts';
    },
  });
  await h.coordinator.afterSuccessfulSave(h.snapshot);
  await h.coordinator.afterSuccessfulSave(h.snapshot);
  assert.equal(calls, 2);
  assert.equal(h.renamed.length, 1);
});

test('tree refresh failure is notified after one successful rename without retrying rename', async () => {
  const h = harness({ listDirectory: async () => { throw new Error('refresh failed'); } });
  await assert.doesNotReject(h.coordinator.afterSuccessfulSave(h.snapshot));
  assert.equal(h.renamed.length, 1);
  assert.equal(h.notices.length, 1);
});

test('rechecks tab identity inside the exclusive rename callback after waiting for a save', async () => {
  const pathMutations = createPathMutationCoordinator();
  const writeStarted = deferred<void>();
  const finishWrite = deferred<void>();
  const blocker = pathMutations.write('/work/untitled.ts', 'saved', async () => {
    writeStarted.resolve(); await finishWrite.promise;
  });
  await writeStarted.promise;
  const probeReached = deferred<void>();
  const h = harness({ pathMutations, fileExists: async () => { probeReached.resolve(); return false; } });
  const task = h.coordinator.afterSuccessfulSave(h.snapshot);
  await probeReached.promise;
  h.setTab(undefined);
  finishWrite.resolve();
  await Promise.all([blocker, task]);
  assert.deepEqual(h.renamed, []);
});

test('rename and save interleaving keeps content and dirty state attached to the migrated tab', async () => {
  const pathMutations = createPathMutationCoordinator();
  const disk = new Map([['/work/untitled.ts', 'old']]);
  let tab = { id: 'tab-1', path: '/work/untitled.ts', name: 'untitled.ts', content: 'latest', dirty: true };
  const renameStarted = deferred<void>(); const finishRename = deferred<void>();
  const auto = createAutoFilenameCoordinator({
    pathMutations,
    getSettings: () => ({ enabled: true, providerId: 'deepseek', modelId: 'deepseek-v4-pro', maxChars: 1024 }),
    isProviderConfigured: async () => true,
    isSelectionCurrent: (providerId: string, modelId: string) => (
      providerId === 'deepseek' && modelId === 'deepseek-v4-pro'
    ),
    getTab: () => tab,
    generateFilenameSuggestion: async () => 'user-service.ts',
    fileExists: async () => false,
    renamePath: async (path: string, name: string) => {
      renameStarted.resolve(); await finishRename.promise;
      const next = `/work/${name}`; disk.set(next, disk.get(path)!); disk.delete(path); return next;
    },
    renameOpenPaths: (_old: string, next: string) => { tab = { ...tab, path: next, name: 'user-service.ts' }; },
    getOpenedFolder: () => null, getShowHidden: () => false,
    listDirectory: async () => [], refreshFolderTree: () => {}, notify: () => {},
  });
  const naming = auto.afterSuccessfulSave({ tabId: tab.id, path: tab.path, name: tab.name, content: tab.content, language: 'typescript' });
  await renameStarted.promise;
  const savedSnapshot = { id: tab.id, path: tab.path, content: tab.content };
  const save = pathMutations.write(savedSnapshot.path, savedSnapshot.content, async (path, content) => {
    disk.set(path, content);
  }).then(() => {
    // Match App autosave: only mark the captured save clean when both path and
    // content still identify the same current tab after the disk write.
    if (tab.id === savedSnapshot.id && tab.path === savedSnapshot.path && tab.content === savedSnapshot.content) {
      tab = { ...tab, dirty: false };
    }
  });
  finishRename.resolve();
  await Promise.all([naming, save]);
  assert.deepEqual(tab, { id: 'tab-1', path: '/work/user-service.ts', name: 'user-service.ts', content: 'latest', dirty: true });
  assert.equal(disk.get('/work/user-service.ts'), 'latest');
  assert.equal(disk.has('/work/untitled.ts'), false);

  const currentSave = { id: tab.id, path: tab.path, content: tab.content };
  await pathMutations.write(currentSave.path, currentSave.content, async (path, content) => { disk.set(path, content); });
  if (tab.id === currentSave.id && tab.path === currentSave.path && tab.content === currentSave.content) {
    tab = { ...tab, dirty: false };
  }
  assert.equal(tab.dirty, false);
  assert.equal(disk.get('/work/user-service.ts'), 'latest');
});
