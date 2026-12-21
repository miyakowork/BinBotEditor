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
  assert.match(outlineSource, /modeToggle\?: ReactNode/);
  assert.match(outlineSource, /\{modeToggle\}/);
});

test('App defaults Markdown to persisted Outline while non-Markdown falls back to files', () => {
  assert.match(appSource, /localStorage\.getItem\('markdownSidebarMode'\)/);
  assert.match(appSource, /saved === 'files' \? 'files' : 'outline'/);
  assert.match(appSource, /localStorage\.setItem\('markdownSidebarMode', mode\)/);
  assert.match(appSource, /const effectiveSidebarMode = activeIsMarkdown \? markdownSidebarMode : 'files'/);
  assert.match(appSource, /effectiveSidebarMode === 'outline'[\s\S]*?<MarkdownOutline/);
});

test('sidebar mode toggle lives in the sidebar header and persists the choice', () => {
  const handler = appSource.match(
    /const handleMarkdownSidebarMode = useCallback\([\s\S]*?\n  \}, \[\]\);/,
  )?.[0] ?? '';
  assert.match(handler, /localStorage\.setItem\('markdownSidebarMode', mode\)/);
  assert.match(handler, /const \{ sidebarVisible, toggleSidebar \} = useEditorStore\.getState\(\);/);
  assert.match(handler, /if \(!sidebarVisible\) toggleSidebar\(\);/);
  assert.doesNotMatch(handler, /prepareDefaultFolder|handleToggleSidebar/);

  assert.match(appSource, /<MarkdownOutline[\s\S]*?modeToggle=\{activeIsMarkdown \? \([\s\S]*?<MarkdownSidebarModeToggle[\s\S]*?mode=\{markdownSidebarMode\}[\s\S]*?onModeChange=\{handleMarkdownSidebarMode\}/);
  assert.match(appSource, /<FileTree[\s\S]*?modeToggle=\{activeIsMarkdown \? \([\s\S]*?<MarkdownSidebarModeToggle/);
  assert.doesNotMatch(appSource, /<Editor[\s\S]*?onMarkdownSidebarModeChange=/);

  assert.match(sidebarToggleSource, /aria-label="Markdown 侧栏视图"/);
  assert.match(sidebarToggleSource, /onModeChange\('files'\)/);
  assert.match(sidebarToggleSource, /onModeChange\('outline'\)/);
  assert.match(sidebarToggleSource, /aria-pressed=\{mode === 'files'\}/);
  assert.match(sidebarToggleSource, /aria-pressed=\{mode === 'outline'\}/);
  assert.match(sidebarToggleSource, />文件树</);
  assert.match(sidebarToggleSource, />Outline</);
  assert.equal((sidebarToggleSource.match(/<FocusSafeButton\b/g) ?? []).length, 2);
});

test('toolbar sidebar toggle shows or hides the Markdown sidebar without opening a folder', () => {
  const handler = appSource.slice(
    appSource.indexOf('const handleToggleSidebar ='),
    appSource.indexOf('// 引导弹窗'),
  );
  assert.match(handler, /currentTab\?\.language === 'markdown'[\s\S]*?toggleSidebar\(\);[\s\S]*?return;/);
});

test('Markdown can show the sidebar without a folder and files mode has an empty state', () => {
  assert.match(
    appSource,
    /sidebarVisible && \(activeIsMarkdown \|\| Boolean\(folderPath && folderTree\?\.length\)\)/,
  );
  assert.match(fileTreeSource, /未打开文件夹/);
  assert.match(fileTreeSource, /modeToggle\?: ReactNode/);
  assert.match(fileTreeSource, /\{modeToggle\}/);
});
