import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const tabSource = readFileSync(new URL('../src/components/TabBar.tsx', import.meta.url), 'utf8');
const treeSource = readFileSync(new URL('../src/components/FileTree.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../src/store/editorStore.ts', import.meta.url), 'utf8');
const opsSource = readFileSync(new URL('../src/utils/fileOps.ts', import.meta.url), 'utf8');
let dialogSource = '';
try {
  dialogSource = readFileSync(new URL('../src/components/RenamePathDialog.tsx', import.meta.url), 'utf8');
} catch {
  // Missing UI is reported as an ordinary RED assertion.
}

test('tab context menu exposes rename only for disk-backed tabs', () => {
  assert.match(tabSource, /label: '重命名…'/);
  assert.match(tabSource, /disabled: !tabPath/);
  assert.match(tabSource, /setPendingRename/);
});

test('file-tree context menu exposes rename for both files and directories', () => {
  assert.match(treeSource, /label: '重命名…'/);
  assert.match(treeSource, /onClick: requestRename/);
  assert.match(treeSource, /<RenamePathDialog/);
});

test('shared rename dialog validates full names and reports backend errors', () => {
  assert.match(dialogSource, /<DialogContent initialFocus=\{inputRef\}/);
  assert.match(dialogSource, /<Input[\s\S]*?ref=\{inputRef\}[\s\S]*?event\.currentTarget\.select\(\)/);
  assert.match(dialogSource, /<form onSubmit=\{handleSubmit\}>/);
  assert.match(dialogSource, /event\.preventDefault\(\);\s*submit\(\);/);
  assert.match(dialogSource, /disabled=\{busy\}\s*type="submit"/);
  assert.doesNotMatch(dialogSource, /onKeyDown=|onClick=\{submit\}/);
  assert.match(dialogSource, /onOpenChange=[^\n]*if \(!open && !renaming\) onCancel\(\)/);
  assert.match(dialogSource, /validatePathName\(name\)[\s\S]*?if \(!problem\) onConfirm\(name\)/);
  assert.match(dialogSource, /const visibleError = validationError \|\| error/);
  assert.match(dialogSource, /role="alert"[^>]*>\{visibleError\}/);
});

test('rename invokes the disk first, synchronizes open paths, and refreshes the tree', () => {
  assert.match(opsSource, /export async function renamePath\(path: string, newName: string\)[\s\S]*?invoke<string>\('rename_path'/);
  assert.match(storeSource, /renameOpenPaths:[\s\S]*?migrateRenamedPath[\s\S]*?detectLanguage/);
  assert.match(tabSource, /await pathMutationCoordinator\.rename\([\s\S]*?renameDestinationPath\(pendingRename\.path, newName\)[\s\S]*?renamePath\(currentPath[\s\S]*?renameOpenPaths\([\s\S]*?listDirectory\([\s\S]*?refreshFolderTree/);
  assert.match(treeSource, /await pathMutationCoordinator\.rename\([\s\S]*?renameDestinationPath\(pendingRename\.path, newName\)[\s\S]*?renamePath\(currentPath[\s\S]*?renameOpenPaths\([\s\S]*?listDirectory\([\s\S]*?refreshFolderTree/);
});
