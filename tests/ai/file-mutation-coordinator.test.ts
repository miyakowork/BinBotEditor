import test from 'node:test';
import assert from 'node:assert/strict';
import { createPathMutationCoordinator } from '../../src/ai/pathMutationCoordinator.ts';

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }

test('a save queued behind rename writes the renamed path, never recreating untitled', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<string>();
  const writes: Array<[string, string]> = [];
  const rename = coordinator.rename('/tmp/untitled.ts', async (path) => { assert.equal(path, '/tmp/untitled.ts'); started.resolve(); return finish.promise; });
  await started.promise;
  const save = coordinator.write('/tmp/untitled.ts', 'new content', async (path, content) => { writes.push([path, content]); });
  finish.resolve('/tmp/user-service.ts');
  await Promise.all([rename, save]);
  assert.deepEqual(writes, [['/tmp/user-service.ts', 'new content']]);
});

test('rename queued behind an active save moves the newly written content', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>(); const events: string[] = [];
  const save = coordinator.write('/tmp/untitled.ts', 'new content', async (path) => { events.push(`write:${path}`); started.resolve(); await finish.promise; });
  await started.promise;
  const rename = coordinator.rename('/tmp/untitled.ts', async (path) => { events.push(`rename:${path}`); return '/tmp/user-service.ts'; });
  finish.resolve();
  await Promise.all([save, rename]);
  assert.deepEqual(events, ['write:/tmp/untitled.ts', 'rename:/tmp/untitled.ts']);
});
