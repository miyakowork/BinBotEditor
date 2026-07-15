import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const moduleUrl = new URL('../src/utils/asyncListenerRegistry.ts', import.meta.url);

test('cleans up an async listener that finishes registering after disposal', async () => {
  assert.equal(existsSync(fileURLToPath(moduleUrl)), true, 'async listener registry should exist');

  const { createAsyncListenerRegistry } = await import(moduleUrl.href);
  let resolveRegistration!: (cleanup: () => void) => void;
  const registration = new Promise<() => void>((resolve) => {
    resolveRegistration = resolve;
  });
  let cleanupCount = 0;
  const registry = createAsyncListenerRegistry();
  const pending = registry.add(registration);

  registry.dispose();
  resolveRegistration(() => { cleanupCount += 1; });
  await pending;

  assert.equal(cleanupCount, 1);
  registry.dispose();
  assert.equal(cleanupCount, 1);
});

test('cleans up an active listener exactly once on disposal', async () => {
  assert.equal(existsSync(fileURLToPath(moduleUrl)), true, 'async listener registry should exist');

  const { createAsyncListenerRegistry } = await import(moduleUrl.href);
  let cleanupCount = 0;
  const registry = createAsyncListenerRegistry();
  await registry.add(Promise.resolve(() => { cleanupCount += 1; }));

  assert.equal(cleanupCount, 0);
  registry.dispose();
  registry.dispose();

  assert.equal(cleanupCount, 1);
});
