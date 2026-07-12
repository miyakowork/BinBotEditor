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
  }, { isDirectory: true });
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

test('migrates queued descendant lineages after a successful directory rename', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>();
  const rename = coordinator.rename('/work/dir', '/work/moved', async (_source, destination) => {
    started.resolve(); await finish.promise; return destination;
  }, { isDirectory: true });
  await started.promise;
  const paths: string[] = [];
  const child = coordinator.write('/work/dir/nested/file.ts', 'child', async (path) => { paths.push(path); });
  const sibling = coordinator.write('/work/directory/file.ts', 'sibling', async (path) => { paths.push(path); });
  finish.resolve();
  await Promise.all([rename, child, sibling]);
  assert.deepEqual(paths, ['/work/moved/nested/file.ts', '/work/directory/file.ts']);
});

test('migrates Windows descendant lineages without matching sibling prefixes', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>();
  const rename = coordinator.rename('C:\\work\\dir', 'C:\\work\\moved', async (_source, destination) => {
    started.resolve(); await finish.promise; return destination;
  }, { isDirectory: true });
  await started.promise;
  const paths: string[] = [];
  const child = coordinator.write('C:\\work\\dir\\nested\\file.ts', 'child', async (path) => { paths.push(path); });
  const sibling = coordinator.write('C:\\work\\directory\\file.ts', 'sibling', async (path) => { paths.push(path); });
  finish.resolve();
  await Promise.all([rename, child, sibling]);
  assert.deepEqual(paths, ['C:\\work\\moved\\nested\\file.ts', 'C:\\work\\directory\\file.ts']);
});

test('does not migrate descendants when the directory rename fails', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>();
  const rename = coordinator.rename('/work/dir', '/work/moved', async () => {
    started.resolve(); await finish.promise; throw new Error('denied');
  }, { isDirectory: true });
  await started.promise;
  const paths: string[] = [];
  const child = coordinator.write('/work/dir/file.ts', 'child', async (path) => { paths.push(path); });
  finish.resolve();
  await assert.rejects(rename, /denied/);
  await child;
  assert.deepEqual(paths, ['/work/dir/file.ts']);
});

test('create queued before rename reserves the destination and prevents overwrite', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>(); const disk = new Set<string>();
  const create = coordinator.create('/work/b.ts', async (path) => { started.resolve(); await finish.promise; disk.add(path); });
  await started.promise;
  let renamed = false;
  const rename = coordinator.rename('/work/a.ts', '/work/b.ts', async () => { renamed = true; return '/work/b.ts'; });
  finish.resolve();
  await create;
  await assert.rejects(rename, /destination.*active/i);
  assert.equal(renamed, false);
  assert.deepEqual([...disk], ['/work/b.ts']);
});

test('create queued after rename conflicts safely and the queue remains usable', async () => {
  const coordinator = createPathMutationCoordinator();
  const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>(); const disk = new Set<string>();
  const blocker = coordinator.write('/work/other.ts', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
  await blockerStarted.promise;
  let renamed = false;
  const rename = coordinator.rename('/work/a.ts', '/work/b.ts', async (_source, destination) => { renamed = true; disk.add(destination); return destination; });
  const create = coordinator.create('/work/b.ts', async (path) => { disk.add(path); });
  finishBlocker.resolve();
  await blocker;
  await assert.rejects(rename, /destination.*active/i);
  await create;
  await coordinator.create('/work/c.ts', async (path) => { disk.add(path); });
  assert.equal(renamed, false);
  assert.deepEqual([...disk], ['/work/b.ts', '/work/c.ts']);
});

test('delete waits for earlier saves and rejects stale descendant saves queued after it', async () => {
  const coordinator = createPathMutationCoordinator();
  const saveStarted = deferred<void>(); const finishSave = deferred<void>(); const events: string[] = [];
  const earlier = coordinator.write('/work/dir/file.ts', 'old', async () => { events.push('save:start'); saveStarted.resolve(); await finishSave.promise; events.push('save:end'); });
  await saveStarted.promise;
  const deletion = coordinator.delete('/work/dir', async (path) => { events.push(`delete:${path}`); });
  let staleRan = false;
  const stale = coordinator.write('/work/dir/file.ts', 'stale', async () => { staleRan = true; });
  finishSave.resolve();
  await earlier;
  await deletion;
  await assert.rejects(stale, /deleted.*queued/i);
  assert.equal(staleRan, false);
  assert.deepEqual(events, ['save:start', 'save:end', 'delete:/work/dir']);
});

test('delete rejects stale descendant rename without deadlocking later explicit work', async () => {
  const coordinator = createPathMutationCoordinator();
  const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
  const blocker = coordinator.write('/other', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
  await blockerStarted.promise;
  const deletion = coordinator.delete('/work/dir', async () => undefined);
  let renamed = false;
  const staleRename = coordinator.rename('/work/dir/a.ts', '/work/dir/b.ts', async () => { renamed = true; return '/work/dir/b.ts'; });
  finishBlocker.resolve();
  await blocker;
  await deletion;
  await assert.rejects(staleRename, /deleted.*queued/i);
  await coordinator.write('/work/dir/new.ts', 'explicit', async () => undefined);
  assert.equal(renamed, false);
});

test('delete rejects a queued rename whose destination would recreate the deleted tree', async () => {
  const coordinator = createPathMutationCoordinator();
  const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
  const blocker = coordinator.write('/other', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
  await blockerStarted.promise;
  const deletion = coordinator.delete('/work/dir', async () => undefined);
  let renamed = false;
  const staleRename = coordinator.rename('/outside/a.ts', '/work/dir/a.ts', async () => { renamed = true; return '/work/dir/a.ts'; });
  finishBlocker.resolve();
  await blocker;
  await deletion;
  await assert.rejects(staleRename, /deleted.*queued/i);
  assert.equal(renamed, false);
});

test('releases a failed delete so later explicit work can proceed', async () => {
  const coordinator = createPathMutationCoordinator();
  await assert.rejects(coordinator.delete('/work/dir', async () => { throw new Error('denied'); }), /denied/);
  let wrote = false;
  await coordinator.write('/work/dir/file.ts', 'explicit', async () => { wrote = true; });
  assert.equal(wrote, true);
});

test('retires migrated descendant aliases so a reused old child path stays independent', async () => {
  const coordinator = createPathMutationCoordinator();
  const started = deferred<void>(); const finish = deferred<void>(); const paths: string[] = [];
  const rename = coordinator.rename('/work/dir', '/work/moved', async (_source, destination) => { started.resolve(); await finish.promise; return destination; }, { isDirectory: true });
  await started.promise;
  const queued = coordinator.write('/work/dir/file.ts', 'queued', async (path) => { paths.push(path); });
  finish.resolve();
  await Promise.all([rename, queued]);
  await coordinator.write('/work/dir/file.ts', 'reused', async (path) => { paths.push(path); });
  assert.deepEqual(paths, ['/work/moved/file.ts', '/work/dir/file.ts']);
});

for (const [label, root, child] of [
  ['Unix', '/work/moved', '/work/moved/child.ts'],
  ['Windows', 'C:\\work\\moved', 'C:\\work\\moved\\child.ts'],
] as const) {
  test(`${label} directory destination reservation rejects a later descendant write before rename reaches disk`, async () => {
    const coordinator = createPathMutationCoordinator();
    const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
    const blocker = coordinator.write('/unrelated/blocker', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
    await blockerStarted.promise;
    let renamed = false;
    const rename = coordinator.rename(root.replace(/moved$/, 'dir'), root, async () => { renamed = true; return root; }, { isDirectory: true });
    const write = coordinator.write(child, 'independent', async () => undefined);
    finishBlocker.resolve();
    await blocker;
    await assert.rejects(rename, /destination.*active/i);
    await write;
    assert.equal(renamed, false);
  });
}

test('directory destination reservation rejects later descendant create and rename destinations', async () => {
  for (const operation of ['create', 'rename'] as const) {
    const coordinator = createPathMutationCoordinator();
    const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
    const blocker = coordinator.write('/blocker', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
    await blockerStarted.promise;
    let directoryRenamed = false;
    const directoryRename = coordinator.rename('/work/dir', '/work/moved', async () => { directoryRenamed = true; return '/work/moved'; }, { isDirectory: true });
    const descendant = operation === 'create'
      ? coordinator.create('/work/moved/child.ts', async () => undefined)
      : coordinator.rename('/outside/child.ts', '/work/moved/child.ts', async (_source, destination) => destination);
    finishBlocker.resolve();
    await blocker;
    await assert.rejects(directoryRename, /destination.*active/i);
    await descendant;
    assert.equal(directoryRenamed, false);
  }
});

test('later directory rename rejects an already active destination descendant without corrupting its mapping', async () => {
  const coordinator = createPathMutationCoordinator();
  const writeStarted = deferred<void>(); const finishWrite = deferred<void>();
  const paths: string[] = [];
  const write = coordinator.write('/work/moved/child.ts', 'active', async (path) => {
    paths.push(path); writeStarted.resolve(); await finishWrite.promise;
  });
  await writeStarted.promise;
  let renamed = false;
  const rename = coordinator.rename('/work/dir', '/work/moved', async () => { renamed = true; return '/work/moved'; }, { isDirectory: true });
  finishWrite.resolve();
  await write;
  await assert.rejects(rename, /destination.*active/i);
  await coordinator.write('/work/moved/child.ts', 'later', async (path) => { paths.push(path); });
  assert.equal(renamed, false);
  assert.deepEqual(paths, ['/work/moved/child.ts', '/work/moved/child.ts']);
});

test('later directory rename rejects already enqueued descendant create and rename reservations', async () => {
  for (const operation of ['create', 'rename'] as const) {
    const coordinator = createPathMutationCoordinator();
    const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
    const blocker = coordinator.write('/blocker', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
    await blockerStarted.promise;
    const descendant = operation === 'create'
      ? coordinator.create('/work/moved/child.ts', async () => undefined)
      : coordinator.rename('/outside/child.ts', '/work/moved/child.ts', async (_source, destination) => destination);
    let directoryRenamed = false;
    const directoryRename = coordinator.rename('/work/dir', '/work/moved', async () => { directoryRenamed = true; return '/work/moved'; }, { isDirectory: true });
    finishBlocker.resolve();
    await Promise.all([blocker, descendant]);
    await assert.rejects(directoryRename, /destination.*active/i);
    assert.equal(directoryRenamed, false);
  }
});

test('directory reservation uses path boundaries and releases after conflict', async () => {
  const coordinator = createPathMutationCoordinator();
  const blockerStarted = deferred<void>(); const finishBlocker = deferred<void>();
  const blocker = coordinator.write('/blocker', '', async () => { blockerStarted.resolve(); await finishBlocker.promise; });
  await blockerStarted.promise;
  const rename = coordinator.rename('/work/dir', '/work/moved', async (_source, destination) => destination, { isDirectory: true });
  const sibling = coordinator.write('/work/movedElsewhere/child.ts', '', async () => undefined);
  const conflict = coordinator.create('/work/moved/child.ts', async () => undefined);
  finishBlocker.resolve();
  await blocker;
  await assert.rejects(rename, /destination.*active/i);
  await Promise.all([sibling, conflict]);
  await coordinator.write('/work/moved/new.ts', '', async () => undefined);
});
