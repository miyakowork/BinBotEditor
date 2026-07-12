import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath) {
  const url = new URL(`../${relativePath}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const buttonSource = readSource('src/components/ui/FocusSafeButton.tsx');
const backdropSource = readSource('src/components/ui/FocusSafeBackdrop.tsx');

test('focus-safe button activates primary pointer down once and preserves keyboard clicks', () => {
  assert.match(buttonSource, /forwardRef/);
  assert.match(buttonSource, /if \(event\.button !== 0 \|\| disabled \|\| event\.defaultPrevented\) return;/);
  assert.match(buttonSource, /event\.preventDefault\(\);\s*onClick\?\.\(event\);/);
  assert.match(buttonSource, /if \(event\.detail === 0\) \{\s*onClick\?\.\(event\);/);
  assert.match(buttonSource, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
});

test('focus-safe backdrop dismisses only primary presses on the backdrop itself', () => {
  assert.match(backdropSource, /if \(event\.button !== 0 \|\| event\.target !== event\.currentTarget\) return;/);
  assert.match(backdropSource, /onDismiss\(\);/);
  assert.match(backdropSource, /onPointerDown=\{handlePointerDown\}/);
});
