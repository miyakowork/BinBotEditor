import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/GlobalSearch.tsx', import.meta.url), 'utf8');

test('outside presses and Escape use the same Base UI close action', () => {
  assert.match(source, /<Dialog open onOpenChange=\{\(open\) => \{ if \(!open\) closeGlobalSearch\(\); \}\}>/);
  assert.doesNotMatch(source, /disablePointerDismissal|useTemporaryFocus|event\.key === 'Escape'/);
});

test('search receives initial focus and interacting inside the popup does not dismiss it', () => {
  assert.match(source, /<DialogContent initialFocus=\{inputRef\}/);
  assert.match(source, /<Input\s+ref=\{inputRef\}/);
  assert.doesNotMatch(source, /on(?:Click|PointerDown|Blur)=\{closeGlobalSearch\}/);
});
