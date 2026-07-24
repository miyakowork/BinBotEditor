import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const fileTreeSource = readFileSync(new URL('../src/components/FileTree.tsx', import.meta.url), 'utf8');
let outlineSource = '';
try {
  outlineSource = readFileSync(new URL('../src/components/MarkdownOutline.tsx', import.meta.url), 'utf8');
} catch {
  // Missing components produce ordinary RED assertions.
}

test('Markdown Outline derives live items from active tab content and jumps by line', () => {
  assert.match(outlineSource, /parseMarkdownOutline\(content\)/);
  assert.match(outlineSource, /setPendingGoToLine\(item\.line\)/);
  assert.match(outlineSource, /paddingLeft:[\s\S]*?item\.level/);
  assert.match(outlineSource, /当前文档没有标题/);
});

test('App defaults Markdown to persisted Outline while non-Markdown falls back to files', () => {
  assert.match(appSource, /localStorage\.getItem\('markdownSidebarMode'\)/);
  assert.match(appSource, /saved === 'files' \? 'files' : 'outline'/);
  assert.match(appSource, /localStorage\.setItem\('markdownSidebarMode', mode\)/);
  assert.match(appSource, /const effectiveSidebarMode = activeIsMarkdown \? markdownSidebarMode : 'files'/);
  assert.match(appSource, /effectiveSidebarMode === 'outline'[\s\S]*?<MarkdownOutline/);
});

test('Markdown toolbar mode selection persists and reopens a hidden sidebar directly', () => {
  const handler = appSource.match(
    /const handleMarkdownSidebarMode = useCallback\([\s\S]*?\n  \}, \[\]\);/,
  )?.[0] ?? '';
  assert.match(handler, /localStorage\.setItem\('markdownSidebarMode', mode\)/);
  assert.match(handler, /const \{ sidebarVisible, toggleSidebar \} = useEditorStore\.getState\(\);/);
  assert.match(handler, /if \(!sidebarVisible\) toggleSidebar\(\);/);
  assert.doesNotMatch(handler, /prepareDefaultFolder|handleToggleSidebar/);
  assert.match(
    appSource,
    /<Editor[\s\S]*?markdownSidebarMode=\{markdownSidebarMode\}[\s\S]*?onMarkdownSidebarModeChange=\{handleMarkdownSidebarMode\}/,
  );
});

test('Markdown can show the sidebar without a folder and files mode has an empty state', () => {
  assert.match(
    appSource,
    /activeWorkspace === 'files'[\s\S]*?&& sidebarVisible[\s\S]*?&& \(activeIsMarkdown \|\| Boolean\(folderPath && folderTree\?\.length\)\)/,
  );
  assert.match(fileTreeSource, /未打开文件夹/);
  assert.doesNotMatch(fileTreeSource, /SidebarModeToggle/);
  assert.doesNotMatch(outlineSource, /SidebarModeToggle/);
});
