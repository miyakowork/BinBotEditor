import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const fileTreeSource = readFileSync(new URL('../src/components/FileTree.tsx', import.meta.url), 'utf8');
let outlineSource = '';
let toggleSource = '';
try {
  outlineSource = readFileSync(new URL('../src/components/MarkdownOutline.tsx', import.meta.url), 'utf8');
  toggleSource = readFileSync(new URL('../src/components/SidebarModeToggle.tsx', import.meta.url), 'utf8');
} catch {
  // Missing components produce ordinary RED assertions.
}

test('Markdown Outline derives live items from active tab content and jumps by line', () => {
  assert.match(outlineSource, /parseMarkdownOutline\(content\)/);
  assert.match(outlineSource, /setPendingGoToLine\(item\.line\)/);
  assert.match(outlineSource, /paddingLeft:[\s\S]*?item\.level/);
  assert.match(outlineSource, /当前文档没有标题/);
});

test('shared sidebar mode toggle exposes files and outline controls', () => {
  assert.match(toggleSource, /mode: 'files' \| 'outline'/);
  assert.match(toggleSource, /onChange: \(mode: 'files' \| 'outline'\) => void/);
  assert.match(toggleSource, /文件树/);
  assert.match(toggleSource, /Outline/);
});

test('App defaults Markdown to persisted Outline while non-Markdown falls back to files', () => {
  assert.match(appSource, /localStorage\.getItem\('markdownSidebarMode'\)/);
  assert.match(appSource, /saved === 'files' \? 'files' : 'outline'/);
  assert.match(appSource, /localStorage\.setItem\('markdownSidebarMode', mode\)/);
  assert.match(appSource, /const effectiveSidebarMode = activeIsMarkdown \? markdownSidebarMode : 'files'/);
  assert.match(appSource, /effectiveSidebarMode === 'outline'[\s\S]*?<MarkdownOutline/);
});

test('Markdown can show the sidebar without a folder and files mode has an empty state', () => {
  assert.match(appSource, /sidebarVisible && \(activeIsMarkdown \|\| Boolean\(folderPath && folderTree\?\.length\)\)/);
  assert.match(fileTreeSource, /未打开文件夹/);
  assert.match(fileTreeSource, /<SidebarModeToggle/);
});
