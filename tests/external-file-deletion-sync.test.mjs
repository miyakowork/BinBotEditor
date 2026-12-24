import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(
  new URL('../src/store/editorStore.ts', import.meta.url),
  'utf8',
);

test('refocus warns once for files newly deleted outside the app', () => {
  assert.match(appSource, /import \{ message \} from '@tauri-apps\/plugin-dialog'/);
  assert.match(appSource, /const isFocusSyncing = useRef\(false\)/);
  assert.match(appSource, /if \(isFocusSyncing\.current\) return/);
  assert.match(appSource, /samePath\(tab\.path, result\.path\)/);
  assert.match(appSource, /const newlyMissingTabs = liveTabs\.filter\([\s\S]*?!tab\.isMissing/);
  assert.match(appSource, /await message\([\s\S]*?title: '文件已删除'/);
});

test('refocus refreshes the open folder tree without changing sidebar visibility', () => {
  assert.match(
    storeSource,
    /refreshFolderTree: \(tree\) => \{\s*set\(\(state\) => \(\{\s*folderTree: tree,[\s\S]*?folderTreeVersion: state\.folderTreeVersion \+ 1,/,
  );
  assert.match(appSource, /const currentFolder = useEditorStore\.getState\(\)\.folderPath/);
  assert.match(appSource, /const tree = await listDirectory\(currentFolder\)/);
  assert.match(appSource, /refreshFolderTree\(tree\)/);
});
