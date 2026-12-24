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
  const sharedDialog = readSource('src/components/ui/dialog.tsx');
  assert.match(sharedDialog, /from '@base-ui\/react\/dialog'/);
  assert.match(sharedDialog, /<DialogPrimitive\.Popup[\s\S]*?aria-modal="true"/);
  assert.match(dialogSource, /<DialogContent ref=\{dialogRef\} initialFocus=\{dialogRef\}/);
  assert.match(dialogSource, /<DialogTitle[\s\S]*?是否保存更改？/);
  assert.match(dialogSource, /if \(!open && !saving\) onCancel\(\)/);
  assert.match(dialogSource, /<form onSubmit=\{handleSubmit\}/);
  assert.match(dialogSource, /if \(!saving\) onSave\(\)/);
  assert.match(dialogSource, /type="submit"\s+disabled=\{saving\}/);
  assert.match(dialogSource, /onClick=\{onDiscard\}/);
  assert.match(dialogSource, /onClick=\{onCancel\}/);
  assert.match(dialogSource, />\s*不保存\s*</);
  assert.match(dialogSource, />\s*取消\s*</);
  assert.match(dialogSource, /saving \? '正在保存…' : '保存'/);
});

test('App requires confirmation for pathless or dirty tabs and routes every tab close through it', () => {
  assert.match(appSource, /const requestCloseTabs = async \(tabIds: string\[\]\) =>[\s\S]*?await documents\.waitForSaves\(\)/);
  assert.match(appSource, /requestedTabs\.filter\(\(tab\) => !tab\.path \|\| tab\.isDirty\)/);
  assert.match(appSource, /filter\(\(tab\) => tab\.path && !tab\.isDirty\)[\s\S]*?closeTab\(tab\.id\)/);
  assert.match(
    appSource,
    /<TabBar[\s\S]*?onNewTab=\{handleNewTab\}[\s\S]*?onCloseTabs=\{requestCloseTabs\}/,
  );
  assert.match(appSource, /menu-close-tab[\s\S]*?requestCloseTabs\(\[activeId\]\)/);

  assert.doesNotMatch(tabBarSource, /closeOtherTabs|closeAllTabs|closeSavedTabs|closeTabsToRight/);
  assert.match(tabBarSource, /onCloseTabs\(\[tabId\]\)/);
  assert.match(tabBarSource, /onCloseTabs\(tabs\.filter\(\(tab\) => tab\.id !== tabId\)\.map\(\(tab\) => tab\.id\)\)/);
  assert.match(tabBarSource, /onCloseTabs\(tabs\.map\(\(tab\) => tab\.id\)\)/);
});

test('saving before close writes disk-backed tabs and opens NewFileDialog for pathless tabs', () => {
  assert.match(
    appSource,
    /const handleSaveBeforeClose = async[\s\S]*?documents\.save\(tab\)[\s\S]*?if \(saved\) completePendingTabClose\(tab\.id\)/,
  );
  assert.match(
    appSource,
    /setPendingNewFileSave\(\{ tabId: tab\.id, defaultDir, closeAfterSave: true \}\)/,
  );
  assert.match(
    appSource,
    /const closeAfterSave = pendingNewFileSave\.closeAfterSave === true;[\s\S]*?if \(closeAfterSave && saved\) completePendingTabClose\(tab\.id\)/,
  );
});

test('terminal close and quit use the same cancellable dialog before ending a running session', () => {
  const prompt = readSource('src/components/TerminalCloseDialog.tsx');
  assert.match(prompt, /initialFocus=\{cancel\}/);
  assert.match(prompt, /onClick=\{\(\) => onAnswer\(false\)\}/);
  assert.match(prompt, /onClick=\{\(\) => onAnswer\(true\)\}/);
  assert.match(appSource, /await confirmTerminalClose\(initial\)[\s\S]*?return;[\s\S]*?selected\.filter\(t => !isFileTab\(t\)\)/);
  assert.match(appSource, /await confirmTerminalClose\(state.tabs\)[\s\S]*?exiting.current = null;[\s\S]*?await invoke\('finish_exit'\)/);
  assert.match(appSource, /autoSaver\.sync\(files, delay\)[\s\S]*?pendingCloseTabIds, shellPrompt\]/);
  const shortcuts = readSource('src/hooks/useKeyboardShortcuts.ts');
  assert.match(shortcuts, /isBusy\(\) \|\| document.querySelector\('\[data-slot="dialog-content"\]'\)/);
});
