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
  SaveChangesDialog: readSource('src/components/SaveChangesDialog.tsx'),
  DefaultFolderDialog: readSource('src/components/DefaultFolderDialog.tsx'),
  RenamePathDialog: readSource('src/components/RenamePathDialog.tsx'),
  DeletePathDialog: readSource('src/components/DeletePathDialog.tsx'),
  Settings: readSource('src/components/Settings.tsx'),
  GlobalSearch: readSource('src/components/GlobalSearch.tsx'),
  CustomSelect: readSource('src/components/ui/CustomSelect.tsx'),
  StatusBar: readSource('src/components/StatusBar.tsx'),
};
const contextMenuSource = readSource('src/components/ContextMenu.tsx');
const focusCoordinatorSource = readSource('src/utils/focusCoordinator.ts');
const remainingActionSources = {
  WelcomeScreen: readSource('src/components/WelcomeScreen.tsx'),
  Editor: readSource('src/components/Editor.tsx'),
  FileTree: readSource('src/components/FileTree.tsx'),
  Settings: readSource('src/components/Settings.tsx'),
  CustomToggle: readSource('src/components/ui/CustomToggle.tsx'),
  ShortcutRecorder: readSource('src/components/ui/ShortcutRecorder.tsx'),
  Toolbar: readSource('src/components/Toolbar.tsx'),
  JsonToolbar: readSource('src/components/JsonToolbar.tsx'),
  MarkdownToolbar: readSource('src/components/MarkdownToolbar.tsx'),
  StatusBar: readSource('src/components/StatusBar.tsx'),
  CommonToolsPage: readSource('src/components/CommonToolsPage.tsx'),
  CommonToolsToolbar: readSource('src/components/CommonToolsToolbar.tsx'),
};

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
  for (const name of ['NewFileDialog', 'SaveChangesDialog', 'DefaultFolderDialog', 'RenamePathDialog', 'DeletePathDialog', 'Settings', 'GlobalSearch', 'StatusBar']) {
    const source = temporarySurfaceSources[name];
    assert.match(source, /role="dialog"/, `${name} should expose a dialog role`);
    assert.match(source, /aria-modal="true"/, `${name} should expose modal semantics`);
  }
});

test('settings opens with neutral focus unless an explicit setting target is requested', () => {
  const settings = temporarySurfaceSources.Settings;
  assert.match(
    settings,
    /useTemporaryFocus\(\{[\s\S]*?initialFocusRef: initialTarget === 'max-tool-tabs' \? maxToolTabsInputRef : dialogRef,[\s\S]*?onEscape: closeSettings/,
  );
  assert.match(settings, /<div ref=\{dialogRef\}[^>]*tabIndex=\{-1\}[^>]*role="dialog"/);
  assert.doesNotMatch(settings, /closeButtonRef/);
});

test('save changes dialog opens with neutral form focus instead of selecting cancel', () => {
  const dialog = temporarySurfaceSources.SaveChangesDialog;
  assert.match(
    dialog,
    /useTemporaryFocus\(\{[\s\S]*?containerRef: dialogRef,[\s\S]*?initialFocusRef: dialogRef,[\s\S]*?onEscape:/,
  );
  assert.match(dialog, /<form[\s\S]*?ref=\{dialogRef\}[\s\S]*?tabIndex=\{-1\}[\s\S]*?role="dialog"/);
  assert.match(dialog, /outline-none/);
  assert.doesNotMatch(dialog, /cancelRef/);
});

test('context menus use semantic focus-safe items and a temporary focus layer', () => {
  assert.match(contextMenuSource, /useTemporaryFocus/);
  assert.match(contextMenuSource, /role="menu"/);
  assert.match(contextMenuSource, /FocusSafeMenuItem/);
});

test('context menus open with neutral container focus instead of selecting an action', () => {
  assert.match(
    contextMenuSource,
    /useTemporaryFocus\(\{ active: true, containerRef: menuRef, initialFocusRef: menuRef, onEscape: onClose \}\)/,
  );
  assert.match(contextMenuSource, /<div[\s\S]*?ref=\{menuRef\}[\s\S]*?tabIndex=\{-1\}[\s\S]*?role="menu"/);
  assert.match(contextMenuSource, /outline-none/);
  assert.doesNotMatch(contextMenuSource, /firstItemRef/);
});

test('dialog Enter behavior uses native button and form semantics exactly once', () => {
  const defaultFolder = temporarySurfaceSources.DefaultFolderDialog;
  assert.doesNotMatch(defaultFolder, /onKeyDown=\{[^\n]*event\.key === 'Enter'/);
  assert.match(defaultFolder, /<FocusSafeButton[\s\S]*?onClick=\{onSkip\}/);
  assert.match(defaultFolder, /<FocusSafeButton[\s\S]*?onClick=\{onSelectFolder\}/);

  const deleteDialog = temporarySurfaceSources.DeletePathDialog;
  assert.match(deleteDialog, /<form[\s\S]*?onSubmit=\{handleSubmit\}/);
  assert.match(deleteDialog, /type="button"[\s\S]*?onClick=\{onCancel\}/);
  assert.match(deleteDialog, /type="submit"/);
  assert.doesNotMatch(deleteDialog, /type="submit"[\s\S]*?onClick=\{onConfirm\}/);
  assert.doesNotMatch(deleteDialog, /type="submit"[\s\S]*?onPointerDown=/);
  assert.match(deleteDialog, /if \(deleting\) return;/);
});

test('shared focus hook is the sole Global Search Escape owner', () => {
  assert.doesNotMatch(temporarySurfaceSources.GlobalSearch, /onKeyDown=\{\(e\) => \{ if \(e\.key === 'Escape'\)/);
});

test('focus coordinator supports the current TypeScript target', () => {
  assert.doesNotMatch(focusCoordinatorSource, /layers\.at\(-1\)/);
  assert.match(focusCoordinatorSource, /layers\.findIndex/);
  assert.match(focusCoordinatorSource, /layers\.splice/);
});

test('remaining ordinary action surfaces use focus-safe buttons', () => {
  for (const [name, source] of Object.entries(remainingActionSources)) {
    assert.doesNotMatch(source, /<button\b/, `${name} should not contain raw ordinary buttons`);
  }
});

test('Editor registers an ownership-safe focus fallback for the current CodeMirror view', () => {
  const editor = remainingActionSources.Editor;
  assert.match(editor, /registerEditorFocusFallback/);
  assert.match(editor, /const unregisterEditorFallback = registerEditorFocusFallback\(\(\) => \{/);
  assert.match(editor, /const current = viewRef\.current;/);
  assert.match(editor, /if \(current && !current\.hasFocus\) current\.focus\(\);/);
  assert.match(editor, /unregisterEditorFallback\(\);/);
});
