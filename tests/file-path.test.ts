import assert from 'node:assert/strict';
import test from 'node:test';
import { useEditorStore } from '../src/store/editorStore.ts';
import { belongsToFolder, directoryOf, joinPath, pathKey, relativeToFolder, samePath, sameTabPath } from '../src/utils/filePath.ts';
import { isPathAffected } from '../src/utils/fileTreeActions.ts';
import { openSystemPaths } from '../src/utils/systemOpenFiles.ts';
import { createPathMutationCoordinator, renameDestinationPath } from '../src/utils/pathMutationCoordinator.ts';

test('new files and rename targets use native separators and retain drive, share and POSIX roots', () => {
  assert.equal(joinPath('C:\\work/', 'draft.txt'), 'C:\\work\\draft.txt');
  assert.equal(joinPath('C:/', 'draft.txt'), 'C:\\draft.txt');
  assert.equal(joinPath('\\\\Server\\Share/', 'Draft.txt'), '\\\\Server\\Share\\Draft.txt');
  assert.equal(joinPath('/', 'draft.txt'), '/draft.txt');
  assert.equal(directoryOf('C:\\draft.txt'), 'C:\\');
  assert.equal(renameDestinationPath('C:\\Work/draft.txt', 'new.txt'), 'C:\\Work\\new.txt');
  assert.equal(renameDestinationPath('/untitled', 'new'), '/new');
});

test('Windows identity handles mixed separators, case, UNC, drive roots and extended prefixes', () => {
  assert.equal(samePath('C:\\work/draft.txt', 'c:/WORK\\Draft.txt'), true);
  assert.equal(samePath('C:/work/./tmp/../file', '\\\\?\\C:\\Work\\file'), true);
  assert.equal(samePath('\\\\?\\UNC\\Server\\Share\\A', '//server/share/a'), true);
  assert.equal(samePath('C:/work/a', 'D:/work/a'), false);
  assert.equal(samePath('//server/share/a', '//server/other/a'), false);
  assert.equal(belongsToFolder('C:\\work\\file', 'c:/'), true);
  assert.equal(relativeToFolder('\\\\Server\\Share\\Src/Code.TS', '//server/share/'), 'Src/Code.TS');
  assert.equal(relativeToFolder('C:\\Work2\\Other', 'c:/work'), null);
  assert.equal(isPathAffected('C:/WORK/temp/file', 'c:\\work', true), true);
  assert.equal(isPathAffected('C:/WORK/temp/file', 'c:\\work\\TEMP\\FILE', false), true);
});

test('POSIX paths stay case-sensitive and a literal backslash is not a directory separator', () => {
  assert.notEqual(pathKey('/work/Readme'), pathKey('/work/README'));
  assert.equal(samePath('/work/a\\b', '/work/a/b'), false);
  assert.equal(belongsToFolder('/work/a\\b', '/work/a'), false);
  assert.equal(relativeToFolder('/Work/A', '/'), 'Work/A');
  assert.equal(belongsToFolder('//server/share/a', '/'), false);
  assert.equal(samePath(null, null), false);
  assert.equal(sameTabPath(null, null), true);
  assert.equal(sameTabPath(null, '/draft'), false);
});

test('reopen and session restore reuse the edited mixed-separator tab and preserve its original content', () => {
  const { getState: get } = useEditorStore;
  useEditorStore.setState({ tabs: [], activeTabId: null });
  const saved = { path: 'C:\\work/draft.txt', name: 'draft.txt', language: 'plaintext', content: 'old' };
  get().addTab(saved);
  const id = get().activeTabId!;
  get().updateContent(id, 'new');
  get().addTab({ ...saved, path: null });
  get().addTab({ ...saved, path: 'C:\\work\\draft.txt' });
  assert.equal(get().activeTabId, id);
  get().insertRestoredTab(0, { ...saved, path: 'c:/WORK/DRAFT.TXT', cursorLine: 1, cursorCol: 1 }, true);
  assert.equal(get().tabs.length, 2);
  assert.equal(get().activeTabId, id);
  assert.equal(get().getActiveTab()?.isDirty, true);
  assert.equal(get().getActiveTab()?.content, 'new');
  get().renameOpenPaths('c:/WORK', 'C:\\Renamed', true);
  assert.equal(get().getActiveTab()?.path, 'C:\\Renamed\\draft.txt');
  assert.equal(get().getActiveTab()?.content, 'new');
  useEditorStore.setState({ tabs: [], activeTabId: null });
});

test('system opens route only the first spelling of each file to disk', async () => {
  const opened: string[] = [];
  await openSystemPaths(['C:/src/test.ts', 'c:\\SRC\\test.ts', '/a', '/A'], {
    getPathKind: async () => 'file',
    openFile: async path => path,
    addTab: path => opened.push(path),
    openFolder: async () => {},
  });
  assert.deepEqual(opened, ['C:/src/test.ts', '/a', '/A']);
});

test('queued writes follow file and folder renames through drive and UNC aliases', async () => {
  const queue = createPathMutationCoordinator();
  const writes: string[] = [];
  const writer = async (path: string) => { writes.push(path); };
  await Promise.all([
    queue.rename('C:/src/file.ts', 'C:\\src\\Moved.ts', async (_, dest) => dest),
    queue.write('c:\\SRC\\file.ts', 'edit', writer),
  ]);
  await Promise.all([
    queue.rename('\\\\?\\UNC\\server\\share\\src', '\\\\server\\share\\Dest', async (_, dest) => dest, { isDirectory: true }),
    queue.write('//SERVER/Share/Src/Sub/File.TS', 'edit', writer),
  ]);
  assert.deepEqual(writes, ['C:\\src\\Moved.ts', '\\\\server\\share\\Dest\\Sub\\File.TS']);
});

test('a queue reservation cannot be bypassed with an equivalent Windows path', async () => {
  const queue = createPathMutationCoordinator();
  const deletion = queue.delete('C:\\WORK', async () => {});
  const staleWrite = queue.write('c:/work/file.ts', 'edit', async () => assert.fail('unexpected write'));
  await Promise.all([deletion, assert.rejects(staleWrite, /deleted/i)]);
  const create = queue.create('C:\\work\\file.ts', async () => {});
  const rename = queue.rename('C:\\work\\a.ts', 'c:/WORK/File.ts', async () => assert.fail('unexpected rename'));
  await Promise.all([create, assert.rejects(rename, /destination.*active/i)]);
});
