import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(
  new URL('../src/store/editorStore.ts', import.meta.url),
  'utf8',
);

test('file workspace shows the sidebar for Markdown Outline or a non-empty opened folder tree', () => {
  assert.match(appSource, /const folderTree = useEditorStore\(\(s\) => s\.folderTree\)/);
  assert.match(
    appSource,
    /const shouldShowSidebar = Boolean\([\s\S]*?activeWorkspace === 'files'[\s\S]*?&& sidebarVisible[\s\S]*?&& \(activeIsMarkdown \|\| Boolean\(folderPath && folderTree\?\.length\)\)/,
  );
  assert.match(appSource, /\{shouldShowSidebar && \([\s\S]*?<MarkdownOutline[\s\S]*?<FileTree[\s\S]*?cursor-col-resize/);
});

test('opening a folder makes its sidebar visible when entries appear', () => {
  assert.match(
    storeSource,
    /openFolder: \(path, tree\) => \{\s*set\(\(state\) => \(\{[\s\S]*?folderPath: path,[\s\S]*?folderTree: tree,[\s\S]*?sidebarVisible: true,/,
  );
});
