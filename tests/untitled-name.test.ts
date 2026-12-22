import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const moduleUrl = new URL('../src/utils/untitledName.ts', import.meta.url);

test('builds an extensionless untitled name from local year through second', async () => {
  assert.equal(existsSync(fileURLToPath(moduleUrl)), true, 'untitled name utility should exist');

  const { createUntitledName, isUntitledName, withUntitledExtension } = await import(moduleUrl.href);

  assert.equal(
    createUntitledName(new Date(2026, 6, 15, 21, 15, 10)),
    '未命名20260715211510',
  );
  assert.equal(
    createUntitledName(new Date(2026, 0, 2, 3, 4, 5)),
    '未命名20260102030405',
  );

  assert.equal(isUntitledName('未命名20260102030405'), true);
  assert.equal(isUntitledName('未命名20260102030405.js'), true);
  assert.equal(isUntitledName('untitled'), true);
  assert.equal(isUntitledName('notes.js'), false);
  assert.equal(withUntitledExtension('未命名20260102030405', '.json'), '未命名20260102030405.json');
  assert.equal(withUntitledExtension('未命名20260102030405.js', '.json'), '未命名20260102030405.json');
  assert.equal(withUntitledExtension('未命名20260102030405', ''), '未命名20260102030405');
});
