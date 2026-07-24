import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const moduleUrl = new URL('../src/utils/systemOpenFiles.ts', import.meta.url);

test('routes unique system paths to files or folders in order and isolates failures', async () => {
  assert.equal(existsSync(fileURLToPath(moduleUrl)), true, 'system-open helper should exist');

  const { openSystemPaths } = await import(moduleUrl.href);
  const steps: string[] = [];
  const added: string[] = [];
  const errors: string[] = [];

  await openSystemPaths(
    ['/tmp/project', '/tmp/one.ts', '/tmp/broken.ts', '/tmp/project', '', '/tmp/two.md'],
    {
      getPathKind: async (path: string) => {
        steps.push(`kind:${path}`);
        return path === '/tmp/project' ? 'directory' : 'file';
      },
      openFile: async (path: string) => {
        steps.push(`file:${path}`);
        if (path === '/tmp/broken.ts') throw new Error('unreadable');
        return { path };
      },
      addTab: (file: { path: string }) => added.push(file.path),
      openFolder: async (path: string) => {
        steps.push(`folder:${path}`);
      },
      onError: (path: string) => errors.push(path),
    },
  );

  assert.deepEqual(steps, [
    'kind:/tmp/project',
    'folder:/tmp/project',
    'kind:/tmp/one.ts',
    'file:/tmp/one.ts',
    'kind:/tmp/broken.ts',
    'file:/tmp/broken.ts',
    'kind:/tmp/two.md',
    'file:/tmp/two.md',
  ]);
  assert.deepEqual(added, ['/tmp/one.ts', '/tmp/two.md']);
  assert.deepEqual(errors, ['/tmp/broken.ts']);
});
