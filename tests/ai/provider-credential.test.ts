import assert from 'node:assert/strict';
import test from 'node:test';

import { deleteProviderCredential } from '../../src/ai/providerCredential.ts';

test('successful credential deletion disables automatic naming through settings persistence', async () => {
  const updates: Array<[string, boolean]> = [];
  await deleteProviderCredential(
    async (providerId) => assert.equal(providerId, 'deepseek'),
    (key, value) => updates.push([key, value]),
  );
  assert.deepEqual(updates, [['aiAutoFilename', false]]);
});

test('failed credential deletion leaves automatic naming unchanged', async () => {
  const updates: Array<[string, boolean]> = [];
  await assert.rejects(deleteProviderCredential(
    async () => { throw new Error('keyring unavailable'); },
    (key, value) => updates.push([key, value]),
  ));
  assert.deepEqual(updates, []);
});
