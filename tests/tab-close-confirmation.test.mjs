import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const readSource = (path) => {
  const url = new URL(`../${path}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
};

const appSource = readSource('src/App.tsx');
const tabBarSource = readSource('src/components/TabBar.tsx');
const dialogSource = readSource('src/components/SaveChangesDialog.tsx');

test('unsaved-close dialog offers save, discard, and cancel with modal focus handling', () => {
  assert.match(dialogSource, /role="dialog"/);
  assert.match(dialogSource, /aria-modal="true"/);
  assert.match(dialogSource, /useTemporaryFocus/);
  assert.match(dialogSource, /onSave/);
  assert.match(dialogSource, /onDiscard/);
  assert.match(dialogSource, /onCancel/);
  assert.match(dialogSource, />\s*不保存\s*</);
  assert.match(dialogSource, />\s*取消\s*</);
  assert.match(dialogSource, /saving \? '正在保存…' : '保存'/);
});

test('App requires confirmation for pathless or dirty tabs and routes every tab close through it', () => {
  assert.match(appSource, /const requestCloseTabs = \(tabIds: string\[\]\) =>/);
  assert.match(appSource, /const requestedFileTabs = requestedTabs\.filter\(isFileTab\)/);
  assert.match(appSource, /requestedFileTabs\.filter\(\(tab\) => !tab\.path \|\| tab\.isDirty\)/);
  assert.match(appSource, /filter\(\(tab\) => !isFileTab\(tab\)\)[\s\S]*?closeTab\(tab\.id\)/);
  assert.match(
    appSource,
    /<TabBar[\s\S]*?onNewFile=\{handleNewFile\}[\s\S]*?onNewTool=\{handleOpenTools\}[\s\S]*?onCloseTabs=\{requestCloseTabs\}/,
  );
  assert.match(appSource, /menu-close-tab[\s\S]*?requestCloseTabs\(\[activeId\]\)/);

  assert.doesNotMatch(tabBarSource, /closeOtherTabs|closeAllTabs|closeSavedTabs|closeTabsToRight/);
  assert.match(tabBarSource, /onCloseTabs\(\[tabId\]\)/);
  assert.match(tabBarSource, /onCloseTabs\(workspaceTabs\.filter\(\(tab\) => tab\.id !== tabId\)\.map\(\(tab\) => tab\.id\)\)/);
  assert.match(tabBarSource, /onCloseTabs\(workspaceTabs\.map\(\(tab\) => tab\.id\)\)/);
});

test('saving before close writes disk-backed tabs and opens NewFileDialog for pathless tabs', () => {
  assert.match(
    appSource,
    /const handleSaveBeforeClose = async[\s\S]*?pathMutationCoordinator\.write\(tab\.path, tab\.content, saveFile\)[\s\S]*?completePendingTabClose\(tab\.id\)/,
  );
  assert.match(
    appSource,
    /setPendingNewFileSave\(\{ tabId: tab\.id, defaultDir, closeAfterSave: true \}\)/,
  );
  assert.match(
    appSource,
    /const closeAfterSave = pendingNewFileSave\.closeAfterSave === true;[\s\S]*?if \(closeAfterSave\) completePendingTabClose\(tab\.id\)/,
  );
});
