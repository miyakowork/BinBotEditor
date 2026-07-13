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
const temporarySurfaceSources = {
  NewFileDialog: readSource('src/components/NewFileDialog.tsx'),
  DefaultFolderDialog: readSource('src/components/DefaultFolderDialog.tsx'),
  RenamePathDialog: readSource('src/components/RenamePathDialog.tsx'),
  DeletePathDialog: readSource('src/components/DeletePathDialog.tsx'),
  Settings: readSource('src/components/Settings.tsx'),
  GlobalSearch: readSource('src/components/GlobalSearch.tsx'),
  CustomSelect: readSource('src/components/ui/CustomSelect.tsx'),
  StatusBar: readSource('src/components/StatusBar.tsx'),
};
const contextMenuSource = readSource('src/components/ContextMenu.tsx');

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

test('temporary surfaces use the shared focus lifecycle without fixed-delay initial focus', () => {
  for (const [name, source] of Object.entries(temporarySurfaceSources)) {
    assert.match(source, /useTemporaryFocus/, `${name} should use useTemporaryFocus`);
    assert.match(source, /containerRef:/, `${name} should provide a focus container`);
    assert.doesNotMatch(source, /setTimeout\(\(\) => [^\n]*\.focus\(/, `${name} should not delay focus with setTimeout`);
  }
  for (const name of ['NewFileDialog', 'DefaultFolderDialog', 'RenamePathDialog', 'DeletePathDialog', 'Settings', 'GlobalSearch', 'StatusBar']) {
    const source = temporarySurfaceSources[name];
    assert.match(source, /role="dialog"/, `${name} should expose a dialog role`);
    assert.match(source, /aria-modal="true"/, `${name} should expose modal semantics`);
  }
});

test('context menus use semantic focus-safe items and a temporary focus layer', () => {
  assert.match(contextMenuSource, /useTemporaryFocus/);
  assert.match(contextMenuSource, /role="menu"/);
  assert.match(contextMenuSource, /FocusSafeMenuItem/);
});
