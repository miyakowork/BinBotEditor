import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const moduleUrl = new URL('../src/utils/systemOpenFiles.ts', import.meta.url);

test('opens unique system paths in order and isolates individual failures', async () => {
  assert.equal(existsSync(fileURLToPath(moduleUrl)), true, 'system-open helper should exist');

  const { openSystemFilePaths } = await import(moduleUrl.href);
  const opened: string[] = [];
  const added: string[] = [];
  const errors: string[] = [];

  await openSystemFilePaths(
    ['/tmp/one.ts', '/tmp/broken.ts', '/tmp/one.ts', '', '/tmp/two.md'],
    {
      openFile: async (path: string) => {
        opened.push(path);
        if (path === '/tmp/broken.ts') throw new Error('unreadable');
        return { path };
      },
      addTab: (file: { path: string }) => added.push(file.path),
      onError: (path: string) => errors.push(path),
    },
  );

  assert.deepEqual(opened, ['/tmp/one.ts', '/tmp/broken.ts', '/tmp/two.md']);
  assert.deepEqual(added, ['/tmp/one.ts', '/tmp/two.md']);
  assert.deepEqual(errors, ['/tmp/broken.ts']);
});
