import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../src/components/NewFileDialog.tsx', import.meta.url),
  'utf8',
);

test('new-file storage path is displayed left-to-right and left-aligned', () => {
  const storageLocation = source.match(
    /\{\/\* 存放位置 \*\/\}[\s\S]*?<span[\s\S]*?<\/span>/,
  )?.[0] ?? '';

  assert.match(storageLocation, /dir="ltr"/);
  assert.match(storageLocation, /className="[^"]*\btext-left\b[^"]*"/);
  assert.doesNotMatch(storageLocation, /dir="rtl"/);
});
