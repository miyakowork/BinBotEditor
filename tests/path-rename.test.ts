import assert from 'node:assert/strict';
import test from 'node:test';
import { migrateRenamedPath, validatePathName } from '../src/utils/pathRename.ts';

test('rename validation accepts a normal full file name', () => {
  assert.equal(validatePathName('renamed.test.ts'), null);
  assert.equal(validatePathName('目录名称'), null);
});

test('rename validation rejects empty, traversal, and path separators', () => {
  assert.equal(validatePathName('   '), '名称不能为空');
  assert.equal(validatePathName('.'), '名称不能是 . 或 ..');
  assert.equal(validatePathName('..'), '名称不能是 . 或 ..');
  assert.equal(validatePathName('nested/name.ts'), '名称不能包含路径分隔符');
  assert.equal(validatePathName('nested\\name.ts'), '名称不能包含路径分隔符');
});

test('file rename migrates only the exact open path', () => {
  assert.equal(migrateRenamedPath('/work/a.ts', '/work/a.ts', '/work/b.ts', false), '/work/b.ts');
  assert.equal(migrateRenamedPath('/work/a.ts.bak', '/work/a.ts', '/work/b.ts', false), null);
});

test('directory rename migrates descendants with boundary safety', () => {
  assert.equal(migrateRenamedPath('/work/foo/a.ts', '/work/foo', '/work/bar', true), '/work/bar/a.ts');
  assert.equal(migrateRenamedPath('/work/foo/nested/a.ts', '/work/foo/', '/work/bar/', true), '/work/bar/nested/a.ts');
  assert.equal(migrateRenamedPath('/work/foobar/a.ts', '/work/foo', '/work/bar', true), null);
});

test('directory rename supports Windows separators', () => {
  assert.equal(
    migrateRenamedPath('C:\\work\\foo\\a.ts', 'C:\\work\\foo', 'C:\\work\\bar', true),
    'C:\\work\\bar\\a.ts',
  );
});
