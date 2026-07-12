import assert from 'node:assert/strict';
import test from 'node:test';
import { isPathAffected } from '../src/utils/fileTreeActions.ts';

test('a file deletion affects only the exact file path', () => {
  assert.equal(isPathAffected('/work/src/a.ts', '/work/src/a.ts', false), true);
  assert.equal(isPathAffected('/work/src/a.ts.bak', '/work/src/a.ts', false), false);
});

test('a directory deletion affects itself and descendants on path boundaries', () => {
  assert.equal(isPathAffected('/work/foo', '/work/foo', true), true);
  assert.equal(isPathAffected('/work/foo/a.ts', '/work/foo', true), true);
  assert.equal(isPathAffected('/work/foo/nested/a.ts', '/work/foo/', true), true);
  assert.equal(isPathAffected('/work/foobar/a.ts', '/work/foo', true), false);
});

test('path matching accepts Windows separators without prefix collisions', () => {
  assert.equal(isPathAffected('C:\\work\\foo\\a.ts', 'C:\\work\\foo', true), true);
  assert.equal(isPathAffected('C:\\work\\foobar\\a.ts', 'C:\\work\\foo', true), false);
});
