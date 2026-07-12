import test from 'node:test';
import assert from 'node:assert/strict';
import { createPathMutationCoordinator } from '../../src/ai/pathMutationCoordinator.ts';

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }

test('a save queued behind rename writes the renamed path, never recreating untitled', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<string>();
  const writes: Array<[string, string]> = [];
  const rename = coordinator.rename('/tmp/untitled.ts', '/tmp/user-service.ts', async (path, destination) => { assert.equal(path, '/tmp/untitled.ts'); assert.equal(destination, '/tmp/user-service.ts'); started.resolve(); await finish.promise; return destination; });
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
  const rename = coordinator.rename('/tmp/untitled.ts', '/tmp/user-service.ts', async (path, destination) => { events.push(`rename:${path}`); return destination; });
  finish.resolve();
  await Promise.all([save, rename]);
  assert.deepEqual(events, ['write:/tmp/untitled.ts', 'rename:/tmp/untitled.ts']);
});

test('retires old-path aliases after the lineage drains so a reused path stays independent', async () => {
  const coordinator = createPathMutationCoordinator();
  await coordinator.rename('/tmp/a.ts', '/tmp/b.ts', async (_path, destination) => destination);
  const writes: string[] = [];
  await coordinator.write('/tmp/a.ts', 'reused', async (path) => { writes.push(path); });
  assert.deepEqual(writes, ['/tmp/a.ts']);
});

test('keeps a chained rename and queued write in one lineage', async () => {
  const coordinator = createPathMutationCoordinator();
  const firstStarted = deferred<void>();
  const finishFirst = deferred<string>();
  const events: string[] = [];
  const first = coordinator.rename('/tmp/a.ts', '/tmp/b.ts', async (path, destination) => {
    events.push(`rename:${path}`); firstStarted.resolve(); await finishFirst.promise; return destination;
  });
  await firstStarted.promise;
  const second = coordinator.rename('/tmp/a.ts', '/tmp/c.ts', async (path, destination) => {
    events.push(`rename:${path}`); return destination;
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
  const rename = coordinator.rename('/tmp/a.ts', '/tmp/b.ts', async () => {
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
  const rename = coordinator.rename('/tmp/a.ts', '/tmp/b.ts', async (_path, destination) => { started.resolve(); await finish.promise; return destination; });
  await started.promise;
  const first = coordinator.write('/tmp/a.ts', 'one', async (path) => { events.push(`one:${path}`); });
  const second = coordinator.write('/tmp/a.ts', 'two', async (path) => { events.push(`two:${path}`); });
  finish.resolve('/tmp/b.ts');
  await Promise.all([rename, first, second]);
  assert.deepEqual(events, ['one:/tmp/b.ts', 'two:/tmp/b.ts']);
});

test('rejects rename when a destination write was already enqueued but is still pending', async () => {
  const coordinator = createPathMutationCoordinator();
  const disk = new Map([['/tmp/a.ts', 'source']]);
  const writeStarted = deferred<void>(); const finishWrite = deferred<void>();
  const write = coordinator.write('/tmp/b.ts', 'independent', async (path, content) => {
    writeStarted.resolve(); await finishWrite.promise; disk.set(path, content);
  });
  await writeStarted.promise;
  let renamed = false;
  const rename = coordinator.rename('/tmp/a.ts', '/tmp/b.ts', async (source, destination) => {
    renamed = true; disk.set(destination, disk.get(source)!); disk.delete(source); return destination;
  });
  finishWrite.resolve();
  await write;
  await assert.rejects(rename, /destination.*active/i);
  assert.equal(renamed, false);
  assert.deepEqual([...disk], [['/tmp/a.ts', 'source'], ['/tmp/b.ts', 'independent']]);
});

test('rejects rename when a destination write is enqueued while rename awaits the disk queue', async () => {
  const coordinator = createPathMutationCoordinator();
  const disk = new Map([['/tmp/a.ts', 'source']]);
  const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
  const blocker = coordinator.write('/tmp/other.ts', 'block', async () => {
    blockerStarted.resolve(); await finishBlocker.promise;
  });
  await blockerStarted.promise;
  let renamed = false;
  const rename = coordinator.rename('/tmp/a.ts', '/tmp/b.ts', async (source, destination) => {
    renamed = true; disk.set(destination, disk.get(source)!); disk.delete(source); return destination;
  });
  const write = coordinator.write('/tmp/b.ts', 'independent', async (path, content) => { disk.set(path, content); });
  finishBlocker.resolve();
  await blocker;
  await assert.rejects(rename, /destination.*active/i);
  await write;
  assert.equal(renamed, false);
  assert.deepEqual([...disk], [['/tmp/a.ts', 'source'], ['/tmp/b.ts', 'independent']]);
});

test('serializes a directory rename with a descendant write', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>(); const events: string[] = [];
  const rename = coordinator.rename('/work/dir', '/work/moved', async (_source, destination) => {
    events.push('rename:start'); started.resolve(); await finish.promise; events.push('rename:end'); return destination;
  });
  await started.promise;
  const write = coordinator.write('/work/dir/file.ts', 'latest', async () => { events.push('write'); });
  await Promise.resolve();
  assert.deepEqual(events, ['rename:start']);
  finish.resolve();
  await Promise.all([rename, write]);
  assert.deepEqual(events, ['rename:start', 'rename:end', 'write']);
});

test('computes rename destinations for slash and backslash paths', async () => {
  const { renameDestinationPath } = await import('../../src/ai/pathMutationCoordinator.ts');
  assert.equal(renameDestinationPath('/work/a.ts', 'b.ts'), '/work/b.ts');
  assert.equal(renameDestinationPath('C:\\work\\a.ts', 'b.ts'), 'C:\\work\\b.ts');
});
