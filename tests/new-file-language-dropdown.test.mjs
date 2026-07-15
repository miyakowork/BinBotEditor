import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../src/components/NewFileDialog.tsx', import.meta.url),
  'utf8',
);

test('language dropdown opens on pointer down before the filename input blur consumes the click', () => {
  const languageSection = source.match(
    /\{\/\* 语言类型 \*\/\}[\s\S]*?<FocusSafeButton[\s\S]*?<\/FocusSafeButton>/,
  )?.[0] ?? '';

  assert.match(
    languageSection,
    /onClick=\{\(\) => setLangDropdownOpen\(\(v\) => !v\)\}/,
  );
  assert.match(source, /import FocusSafeButton from '\.\/ui\/FocusSafeButton';/);
});

test('new-file backdrop closes on pointer down without treating dialog content as the backdrop', () => {
  assert.match(
    source,
    /<FocusSafeBackdrop\s+className="fixed inset-0[^\"]*"\s+onDismiss=\{onCancel\}/,
  );
});

test('new-file backdrop applies the shared gaussian blur treatment', () => {
  assert.match(
    source,
    /className="fixed inset-0[^\"]*\bbackdrop-blur-sm\b[^\"]*"/,
  );
});

test('new-file dialog accepts initial filename and language while preserving defaults', () => {
  assert.match(source, /initialBaseName\?: string/);
  assert.match(source, /initialLanguage\?: string/);
  assert.match(source, /initialBaseName = 'untitled'/);
  assert.match(source, /initialLanguage = 'markdown'/);
  assert.match(source, /useState\(initialBaseName\)/);
  assert.match(source, /useState\(initialLanguage\)/);
});
