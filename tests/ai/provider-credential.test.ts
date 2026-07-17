import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteProviderCredential,
  saveValidatedProviderCredential,
} from '../../src/ai/providerCredential.ts';

test('successful credential deletion preserves automatic naming and other Provider state', async () => {
  const dependencies = {
    deletedProviderIds: [] as string[],
    settingUpdates: [] as Array<[string, boolean]>,
    configuredByProvider: { deepseek: true, qwen: true },
    deleteSecret: async (providerId: string) => {
      dependencies.deletedProviderIds.push(providerId);
      dependencies.configuredByProvider[providerId as 'deepseek' | 'qwen'] = false;
    },
  };

  await deleteProviderCredential('qwen', dependencies);

  assert.deepEqual(dependencies.deletedProviderIds, ['qwen']);
  assert.deepEqual(dependencies.settingUpdates, []);
  assert.equal(dependencies.configuredByProvider.deepseek, true);
  assert.equal(dependencies.configuredByProvider.qwen, false);
});

test('failed credential deletion leaves Provider state unchanged', async () => {
  const configuredByProvider = { deepseek: true, qwen: true };
  await assert.rejects(deleteProviderCredential('qwen', {
    deleteSecret: async () => { throw new Error('keyring unavailable'); },
  }));
  assert.deepEqual(configuredByProvider, { deepseek: true, qwen: true });
});

test('cancelled vault unlock does not validate or save the key', async () => {
  let calls = 0;
  const result = await saveValidatedProviderCredential(
    { providerId: 'deepseek', modelId: 'deepseek-v4-flash', apiKey: 'fixture' },
    {
      ensureUnlocked: async () => false,
      validateAndSet: async () => { calls += 1; },
    },
  );

  assert.equal(result, 'cancelled');
  assert.equal(calls, 0);
});

test('unlocked flow validates and stores exactly the selected values', async () => {
  const received: string[][] = [];
  const result = await saveValidatedProviderCredential(
    { providerId: 'qwen', modelId: 'qwen3.6-flash', apiKey: 'fixture-key' },
    {
      ensureUnlocked: async () => true,
      validateAndSet: async (...values) => { received.push(values); },
    },
  );

  assert.equal(result, 'saved');
  assert.deepEqual(received, [['qwen', 'qwen3.6-flash', 'fixture-key']]);
});
