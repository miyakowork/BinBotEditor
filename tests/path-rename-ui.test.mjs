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
  assert.match(dialogSource, /role="dialog"/);
  assert.match(dialogSource, /validatePathName/);
  assert.match(dialogSource, /autoFocus/);
  assert.match(dialogSource, /event\.key === 'Enter'/);
  assert.match(dialogSource, /event\.key === 'Escape'/);
  assert.match(dialogSource, /error/);
});

test('rename invokes the disk first, synchronizes open paths, and refreshes the tree', () => {
  assert.match(opsSource, /export async function renamePath\(path: string, newName: string\)[\s\S]*?invoke<string>\('rename_path'/);
  assert.match(storeSource, /renameOpenPaths:[\s\S]*?migrateRenamedPath[\s\S]*?detectLanguage/);
  assert.match(tabSource, /await pathMutationCoordinator\.rename\([\s\S]*?renameDestinationPath\(pendingRename\.path, newName\)[\s\S]*?renamePath\(currentPath[\s\S]*?renameOpenPaths\([\s\S]*?listDirectory\([\s\S]*?refreshFolderTree/);
  assert.match(treeSource, /await pathMutationCoordinator\.rename\([\s\S]*?renameDestinationPath\(pendingRename\.path, newName\)[\s\S]*?renamePath\(currentPath[\s\S]*?renameOpenPaths\([\s\S]*?listDirectory\([\s\S]*?refreshFolderTree/);
});
