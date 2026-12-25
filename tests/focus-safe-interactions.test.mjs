import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath) {
  const url = new URL(`../${relativePath}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const buttonSource = readSource('src/components/ui/FocusSafeButton.tsx');
const dialogSource = readSource('src/components/ui/dialog.tsx');
const menuSource = readSource('src/components/ui/dropdown-menu.tsx');
const menuItemSource = readSource('src/components/ui/FocusSafeMenuItem.tsx');
const navigationItemSource = readSource('src/components/ui/FocusSafeNavigationItem.tsx');
const temporarySurfaceSources = {
  NewFileDialog: readSource('src/components/NewFileDialog.tsx'),
  SaveChangesDialog: readSource('src/components/SaveChangesDialog.tsx'),
  DefaultFolderDialog: readSource('src/components/DefaultFolderDialog.tsx'),
  RenamePathDialog: readSource('src/components/RenamePathDialog.tsx'),
  DeletePathDialog: readSource('src/components/DeletePathDialog.tsx'),
  Settings: readSource('src/components/Settings.tsx'),
  GlobalSearch: readSource('src/components/GlobalSearch.tsx'),
  StatusBar: readSource('src/components/StatusBar.tsx'),
};
const contextMenuSource = readSource('src/components/ContextMenu.tsx');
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

test('Base UI owns the modal portal, backdrop, and focus scope', () => {
  assert.match(dialogSource, /from '@base-ui\/react\/dialog'/);
  assert.match(dialogSource, /DialogPrimitive\.Portal>[\s\S]*?<DialogPrimitive\.Backdrop[\s\S]*?<DialogPrimitive\.Popup/);
  assert.match(dialogSource, /aria-modal="true"/);
  assert.doesNotMatch(dialogSource, /finalFocus=\{false\}|useTemporaryFocus/);
});

test('semantic buttons compose Base UI while keeping navigation ownership', () => {
  assert.match(buttonSource, /<Button\s/);
  assert.match(readSource('src/components/ui/button.tsx'), /from '@base-ui\/react\/button'/);
  assert.match(menuItemSource, /<ContextMenu\.Item[\s\S]*?nativeButton[\s\S]*?render=\{<FocusSafeButton/);
  assert.match(navigationItemSource, /data-focus-navigation-owner/);
});

test('dialogs expose a name and an explicit initial focus without a second focus trap', () => {
  for (const [name, source] of Object.entries(temporarySurfaceSources)) {
    assert.match(source, /<Dialog open onOpenChange=/, name);
    assert.match(source, /<DialogContent[^>]*initialFocus=\{\w+\}/, name);
    assert.match(source, /<DialogTitle\b/, name);
    assert.doesNotMatch(source, /useTemporaryFocus|FocusSafeBackdrop|setTimeout\(\(\) => [^\n]*\.focus\(/, name);
  }
});

test('settings and save confirmation use neutral focus, deletion starts on Cancel', () => {
  const { Settings, SaveChangesDialog, DeletePathDialog } = temporarySurfaceSources;
  for (const source of [Settings, SaveChangesDialog]) {
    assert.match(source, /<DialogContent\s+ref=\{dialogRef\}\s+initialFocus=\{dialogRef\}/);
  }
  assert.match(SaveChangesDialog, /<form onSubmit=\{handleSubmit\}>/);
  assert.match(DeletePathDialog, /initialFocus=\{cancelRef\}/);
  assert.match(DeletePathDialog, /ref=\{cancelRef\}[\s\S]*?onClick=\{onCancel\}/);
});

test('selectors open on the initial press and contain Escape inside the popup', () => {
  const source = readSource('src/components/ui/CustomSelect.tsx');
  assert.match(source, /if \(event\.button !== 0 \|\| disabled \|\| event\.defaultPrevented\) return;/);
  assert.match(source, /event\.preventDefault\(\);[\s\S]*?setOpen\(\(current\) => !current\)/);
  for (const kind of ['Select', 'Combobox']) {
    assert.match(source, new RegExp('<' + kind + 'Trigger [^>]*onPointerDown=\\{toggleOnPress\\}'));
    const primitive = readSource('src/components/ui/' + kind.toLowerCase() + '.tsx');
    assert.match(primitive, /<Primitive\.Popup[\s\S]*?event\.key === 'Escape'\) event\.stopPropagation\(\)/);
  }
});

test('context menus start with neutral popup focus and let Base UI restore it', () => {
  assert.match(contextMenuSource, /<ContextMenuRoot open onOpenChange=/);
  assert.match(contextMenuSource, /<ContextMenuContent[\s\S]*?tabIndex=\{-1\}/);
  assert.match(contextMenuSource, /<FocusSafeMenuItem/);
  assert.match(menuSource, /<ContextMenu\.Popup/);
  assert.doesNotMatch(contextMenuSource, /firstItemRef|useTemporaryFocus|finalFocus=\{false\}/);
});

test('closing a dialog restores focus only when the regular target is unavailable', () => {
  const sharedDialog = readSource('src/components/ui/dialog.tsx');
  assert.match(sharedDialog, /const \[previous\] = useState\([\s\S]*?document\.activeElement/);
  assert.match(sharedDialog, /props\.finalFocus === undefined/);
  assert.match(sharedDialog, /requestAnimationFrame\(\(\) => restoreDialogFocus\(previous, document\)\)/);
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
