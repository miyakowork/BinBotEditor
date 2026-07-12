import assert from 'node:assert/strict';
import test from 'node:test';

import { createAutoFilenameCoordinator } from '../../src/ai/autoRename.ts';
import { generateFilenameSuggestion } from '../../src/ai/generateFilename.ts';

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
  const dependencies = {
    getSettings: () => ({ enabled: true, configured: true, providerId: 'deepseek', maxChars: 1024 }),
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
  };
}

test('does nothing when disabled, unconfigured, or basename is not untitled', async () => {
  for (const settings of [
    { enabled: false, configured: true, providerId: 'deepseek', maxChars: 1024 },
    { enabled: true, configured: false, providerId: 'deepseek', maxChars: 1024 },
  ]) {
    const h = harness({ getSettings: () => settings });
    await h.coordinator.afterSuccessfulSave(h.snapshot);
    assert.equal(h.generated.length, 0);
  }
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

test('deduplicates concurrent saves for the same tab and path', async () => {
  const pendingSettings = deferred<{ enabled: boolean; configured: boolean; providerId: string; maxChars: number }>();
  const pending = deferred<string>();
  let settingsCalls = 0;
  let calls = 0;
  const h = harness({
    getSettings: () => { settingsCalls++; return pendingSettings.promise; },
    generateFilenameSuggestion: () => { calls++; return pending.promise; },
  });
  const first = h.coordinator.afterSuccessfulSave(h.snapshot);
  const second = h.coordinator.afterSuccessfulSave(h.snapshot);
  assert.equal(settingsCalls, 1);
  pendingSettings.resolve({ enabled: true, configured: true, providerId: 'deepseek', maxChars: 1024 });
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
