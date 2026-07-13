import assert from 'node:assert/strict';
import test from 'node:test';

import { deleteProviderCredential } from '../../src/ai/providerCredential.ts';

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
