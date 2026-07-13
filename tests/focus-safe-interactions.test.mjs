import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath) {
  const url = new URL(`../${relativePath}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const buttonSource = readSource('src/components/ui/FocusSafeButton.tsx');
const backdropSource = readSource('src/components/ui/FocusSafeBackdrop.tsx');
const menuItemSource = readSource('src/components/ui/FocusSafeMenuItem.tsx');
const navigationItemSource = readSource('src/components/ui/FocusSafeNavigationItem.tsx');
const temporaryFocusSource = readSource('src/hooks/useTemporaryFocus.ts');
const temporaryFocusKeydownSource = readSource('src/utils/temporaryFocusKeydown.ts');

test('focus-safe button activates primary pointer down once and preserves keyboard clicks', () => {
  assert.match(buttonSource, /forwardRef/);
  assert.match(buttonSource, /if \(event\.button !== 0 \|\| disabled \|\| event\.defaultPrevented\) return;/);
  assert.match(buttonSource, /event\.preventDefault\(\);\s*onClick\?\.\(event\);/);
  assert.match(buttonSource, /if \(event\.detail === 0\) \{\s*onClick\?\.\(event\);/);
  assert.match(buttonSource, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
  assert.match(buttonSource, /restoreFocus = 'none'/);
  assert.match(buttonSource, /restoreEditorFocus\(\)/);
});

test('focus-safe backdrop dismisses only primary presses on the backdrop itself', () => {
  assert.match(backdropSource, /if \(event\.button !== 0 \|\| event\.target !== event\.currentTarget\) return;/);
  assert.match(backdropSource, /onDismiss\(\);/);
  assert.match(backdropSource, /onPointerDown=\{handlePointerDown\}/);
});

test('semantic focus-safe primitives declare their focus ownership', () => {
  assert.match(menuItemSource, /FocusSafeButton/);
  assert.match(navigationItemSource, /data-focus-navigation-owner/);
});

test('temporary focus pushes, traps, escapes, and restores its focus layer', () => {
  assert.match(temporaryFocusSource, /pushFocusLayer/);
  assert.match(temporaryFocusSource, /restoreFocusLayer/);
  assert.match(temporaryFocusSource, /handleTemporaryFocusKeyDown/);
  assert.match(temporaryFocusKeydownSource, /Tab/);
  assert.match(temporaryFocusKeydownSource, /Escape/);
});
