import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const numberInputSource = readFileSync(
  new URL('../src/components/ui/CustomNumberInput.tsx', import.meta.url),
  'utf8',
);
const settingsSource = readFileSync(
  new URL('../src/components/Settings.tsx', import.meta.url),
  'utf8',
);

test('number input keeps an editable text draft instead of immediately restoring the numeric value', () => {
  assert.match(numberInputSource, /<Input\s[\s\S]*?type="number"/);
  assert.match(numberInputSource, /useState\(String\(value\)\)/);
  assert.match(numberInputSource, /setDraft\(String\(value\)\);\s*\}, \[value\]\)/);
  assert.match(numberInputSource, /value=\{draft\}/);
  assert.match(numberInputSource, /const raw = e\.target\.value;\s*setDraft\(raw\);/);
  assert.match(numberInputSource, /if \(raw === ''\) return;/);
});

test('number input normalizes empty and out-of-range drafts when editing finishes', () => {
  assert.match(numberInputSource, /const commitDraft = \(\) => \{/);
  assert.match(numberInputSource, /Math\.min\(max, Math\.max\(min, parsed\)\)/);
  assert.match(numberInputSource, /onBlur=\{commitDraft\}/);
  assert.match(numberInputSource, /if \(e\.nativeEvent\.isComposing \|\| e\.nativeEvent\.keyCode === 229\) return;/);
  assert.match(numberInputSource, /if \(e\.key === 'Enter'\) e\.currentTarget\.blur\(\);/);
});

test('editor, sidebar, and interface font sizes all use the shared number input', () => {
  for (const key of ['fontSize', 'sidebarFontSize', 'uiFontSize']) {
    assert.match(
      settingsSource,
      new RegExp(`<CustomNumberInput[\\s\\S]*?value=\\{settings\\.${key}\\}[\\s\\S]*?onChange=\\{\\(v\\) => set\\('${key}', v\\)\\}`),
    );
  }
});
