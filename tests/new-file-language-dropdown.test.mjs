import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../src/components/NewFileDialog.tsx', import.meta.url),
  'utf8',
);

test('language dropdown opens on pointer down before the filename input blur consumes the click', () => {
  const languageSection = source.match(
    /\{\/\* 语言类型 \*\/\}[\s\S]*?<button[\s\S]*?<\/button>/,
  )?.[0] ?? '';

  assert.match(
    languageSection,
    /onPointerDown=\{\(\) => setLangDropdownOpen\(\(v\) => !v\)\}/,
  );
  assert.doesNotMatch(
    languageSection,
    /onClick=\{\(\) => setLangDropdownOpen\(\(v\) => !v\)\}/,
  );
});

test('new-file backdrop closes on pointer down without treating dialog content as the backdrop', () => {
  assert.match(
    source,
    /className="fixed inset-0[^\"]*"\s+onPointerDown=\{\(e\) => \{\s+if \(e\.target === e\.currentTarget\) onCancel\(\);/,
  );
  assert.doesNotMatch(
    source,
    /className="fixed inset-0[^\"]*"\s+onClick=\{\(e\) => \{\s+if \(e\.target === e\.currentTarget\) onCancel\(\);/,
  );
});
