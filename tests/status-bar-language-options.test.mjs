import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(
  new URL('../src/components/StatusBar.tsx', import.meta.url),
  'utf8',
);

test('language option icons and labels share a left-aligned content row', () => {
  const option = source.match(
    /<FocusSafeButton\b[^>]*onClick=\{\(\) => handleSelect\(lang\.id\)\}[\s\S]*?<\/FocusSafeButton>/,
  )?.[0] ?? '';

  assert.match(option, /className=\{`[^`]*\btext-left\b[^`]*`\}/);
  assert.match(option, /<span className="[^"]*\btext-left\b[^"]*">\{lang\.name\}<\/span>/);
  assert.match(option, /<Icon size=\{16\} className="shrink-0" \/>/);
});
