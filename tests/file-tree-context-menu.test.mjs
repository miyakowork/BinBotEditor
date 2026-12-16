import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const treeSource = readFileSync(new URL('../src/components/FileTree.tsx', import.meta.url), 'utf8');
const menuSource = readFileSync(new URL('../src/components/ContextMenu.tsx', import.meta.url), 'utf8');
let dialogSource = '';
try {
  dialogSource = readFileSync(new URL('../src/components/DeletePathDialog.tsx', import.meta.url), 'utf8');
} catch {
  // A missing component is an ordinary RED assertion, not a test-loader error.
}
const fileOpsSource = readFileSync(new URL('../src/utils/fileOps.ts', import.meta.url), 'utf8');

test('each file-tree row opens the shared context menu without invoking its click action', () => {
  assert.match(treeSource, /onContextMenu=\{handleContextMenu\}/);
  assert.match(treeSource, /event\.preventDefault\(\)/);
  assert.match(treeSource, /event\.stopPropagation\(\)/);
  assert.match(treeSource, /<ContextMenu[\s\S]*?items=\{contextMenu\.items\}/);
  assert.match(treeSource, /label: '在文件管理器中显示'/);
  assert.match(treeSource, /label: entry\.is_dir \? '删除文件夹…' : '删除文件…'/);
});

test('delete menu items have shared danger presentation', () => {
  assert.match(menuSource, /danger\?: boolean/);
  const menuItem = readFileSync(new URL('../src/components/ui/FocusSafeMenuItem.tsx', import.meta.url), 'utf8');
  assert.match(menuSource, /item\.danger \? 'destructive'/);
  assert.match(menuItem, /variant === 'destructive'[\s\S]*?text-destructive/);
  assert.match(treeSource, /danger: true/);
});

test('confirmation dialog explains recursive deletion and unsaved changes', () => {
  assert.match(dialogSource, /<DialogContent initialFocus=\{cancelRef\}/);
  assert.match(dialogSource, /此操作将递归删除其中的所有文件和子文件夹/);
  assert.match(dialogSource, /存在未保存的修改，继续删除将永久丢失这些修改/);
  assert.match(dialogSource, /删除文件夹|删除文件/);
  assert.match(dialogSource, /error/);
});

test('deletion is disk-first, then closes affected tabs and refreshes the root tree', () => {
  assert.match(fileOpsSource, /export async function deletePath\(path: string\)[\s\S]*?invoke<void>\('delete_path'/);
  assert.match(treeSource, /await pathMutationCoordinator\.delete\([\s\S]*?pendingDelete\.path[\s\S]*?deletePath\(currentPath\)[\s\S]*?affectedTabs\.forEach[\s\S]*?closeTab[\s\S]*?await listDirectory\(folderPath, showHidden\)[\s\S]*?refreshFolderTree/);
  assert.match(treeSource, /tabs\.some\([\s\S]*?tab\.isDirty[\s\S]*?isPathAffected/);
  assert.match(treeSource, /catch \(error\)[\s\S]*?setDeleteError/);
});
