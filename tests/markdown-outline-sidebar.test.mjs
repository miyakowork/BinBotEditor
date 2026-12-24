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
const sidebarToggleSource = readFileSync(
  new URL('../src/components/MarkdownSidebarModeToggle.tsx', import.meta.url),
  'utf8',
);

test('Markdown Outline derives live items from active tab content and jumps by line', () => {
  assert.match(outlineSource, /parseMarkdownOutline\(content\)/);
  assert.match(outlineSource, /setPendingGoToLine\(item\.line\)/);
  assert.match(outlineSource, /paddingLeft:[\s\S]*?item\.level/);
  assert.match(outlineSource, /当前文档没有标题/);
  assert.match(outlineSource, /sidebar-content/);
});

test('opening Markdown defaults to visible Outline regardless of old file tree and hidden preferences', () => {
  assert.doesNotMatch(appSource, /localStorage\.(?:getItem|setItem)\('markdownSidebarMode'/);
  assert.match(appSource, /const markdownSidebarMode = markdownSidebar\?\.mode \?\? 'outline'/);
  assert.match(appSource, /const sidebarVisible = activeIsMarkdown\s*\? markdownSidebar\?\.visible \?\? true/);
  assert.match(appSource, /const showOutline = activeIsMarkdown && markdownSidebarMode === 'outline'/);
  assert.match(appSource, /showOutline && \(\s*<MarkdownOutline\s+key=\{activeTab\.id\}/);
});

test('manual mode is scoped to the active Markdown tab and the file tree stays mounted behind Outline', () => {
  assert.match(appSource, /const markdownTabId = activeIsMarkdown \? activeTab\.id : null/);
  assert.match(appSource, /markdownSidebar\.tabId !== markdownTabId\) \{\s*setMarkdownSidebar\(null\)/);
  assert.match(appSource, /<MarkdownSidebarModeToggle\s+mode=\{markdownSidebarMode\}\s+onModeChange=\{\(mode\) => setMarkdownSidebar\(\{ tabId: markdownTabId, mode, visible: true \}\)/);
  assert.match(appSource, /\{markdownModeToggle\}[\s\S]*?<MarkdownOutline[\s\S]*?<div className=\{showOutline \? 'hidden' : 'contents'\}>\s*<FileTree \/>/);
  assert.equal((appSource.match(/\{markdownModeToggle\}/g) ?? []).length, 1, 'one stable header across both modes');
});

test('sidebar mode toggle lives in the sidebar header', () => {
  assert.doesNotMatch(appSource, /<Editor[\s\S]*?onMarkdownSidebarModeChange=/);

  assert.match(sidebarToggleSource, /aria-label="Markdown 侧栏视图"/);
  assert.match(sidebarToggleSource, /onModeChange\('files'\)/);
  assert.match(sidebarToggleSource, /onModeChange\('outline'\)/);
  assert.match(sidebarToggleSource, /aria-pressed=\{mode === 'files'\}/);
  assert.match(sidebarToggleSource, /aria-pressed=\{mode === 'outline'\}/);
  assert.match(sidebarToggleSource, />\s*文件树\s*<span ref=\{mode === 'files' \? activeLine/);
  assert.match(sidebarToggleSource, />\s*Outline\s*<span ref=\{mode === 'outline' \? activeLine/);
  assert.equal((sidebarToggleSource.match(/<FocusSafeButton\b/g) ?? []).length, 2);
});

test('toolbar and palette toggle only the current Markdown sidebar without opening a folder', () => {
  const handler = appSource.slice(
    appSource.indexOf('const handleToggleSidebar ='),
    appSource.indexOf('// 引导弹窗'),
  );
  assert.match(handler, /currentTab\?\.language === 'markdown'[\s\S]*?setMarkdownSidebar[\s\S]*?visible: !\(current\?\.visible \?\? true\)[\s\S]*?return;/);
  assert.match(appSource, /<Toolbar\s+[^>]*?onOpenSearch=[\s\S]*?onToggleSidebar=\{handleToggleSidebar\}/);
  assert.match(appSource, /<CommandPalette\s+onToggleSidebar=\{handleToggleSidebar\}/);
});

test('Markdown can show the sidebar without a folder and files mode has an empty state', () => {
  assert.match(
    appSource,
    /const hasSidebarContent = activeIsMarkdown \|\| Boolean\(folderPath && folderTree\?\.length\)/,
  );
  assert.match(fileTreeSource, /未打开文件夹/);
  assert.match(fileTreeSource, /sidebar-content/);
});
