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

test('retires old-path aliases after the lineage drains so a reused path stays independent', async () => {
  const coordinator = createPathMutationCoordinator();
  await coordinator.rename('/tmp/a.ts', async () => '/tmp/b.ts');
  const writes: string[] = [];
  await coordinator.write('/tmp/a.ts', 'reused', async (path) => { writes.push(path); });
  assert.deepEqual(writes, ['/tmp/a.ts']);
});

test('keeps a chained rename and queued write in one lineage', async () => {
  const coordinator = createPathMutationCoordinator();
  const firstStarted = deferred<void>();
  const finishFirst = deferred<string>();
  const events: string[] = [];
  const first = coordinator.rename('/tmp/a.ts', async (path) => {
    events.push(`rename:${path}`); firstStarted.resolve(); return finishFirst.promise;
  });
  await firstStarted.promise;
  const second = coordinator.rename('/tmp/a.ts', async (path) => {
    events.push(`rename:${path}`); return '/tmp/c.ts';
  });
  const write = coordinator.write('/tmp/a.ts', 'latest', async (path) => { events.push(`write:${path}`); });
  finishFirst.resolve('/tmp/b.ts');
  await Promise.all([first, second, write]);
  assert.deepEqual(events, ['rename:/tmp/a.ts', 'rename:/tmp/b.ts', 'write:/tmp/c.ts']);
});

test('failed rename releases the lineage and does not redirect queued or later writes', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>();
  const finish = deferred<void>();
  const rename = coordinator.rename('/tmp/a.ts', async () => {
    started.resolve(); await finish.promise; throw new Error('denied');
  });
  await started.promise;
  const writes: string[] = [];
  const queued = coordinator.write('/tmp/a.ts', 'queued', async (path) => { writes.push(path); });
  finish.resolve();
  await assert.rejects(rename, /denied/);
  await queued;
  await coordinator.write('/tmp/a.ts', 'later', async (path) => { writes.push(path); });
  assert.deepEqual(writes, ['/tmp/a.ts', '/tmp/a.ts']);
});

test('operations enqueued concurrently during rename retain FIFO order', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<string>(); const events: string[] = [];
  const rename = coordinator.rename('/tmp/a.ts', async () => { started.resolve(); return finish.promise; });
  await started.promise;
  const first = coordinator.write('/tmp/a.ts', 'one', async (path) => { events.push(`one:${path}`); });
  const second = coordinator.write('/tmp/a.ts', 'two', async (path) => { events.push(`two:${path}`); });
  finish.resolve('/tmp/b.ts');
  await Promise.all([rename, first, second]);
  assert.deepEqual(events, ['one:/tmp/b.ts', 'two:/tmp/b.ts']);
});
