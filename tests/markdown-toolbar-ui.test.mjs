import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath) {
  const url = new URL(`../${relativePath}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const editorSource = readSource('src/components/Editor.tsx');
const statusBarSource = readSource('src/components/StatusBar.tsx');
const toolbarSource = readSource('src/components/MarkdownToolbar.tsx');

test('editor shows the Markdown toolbar only for Markdown tabs and wires code/preview mode', () => {
  assert.match(editorSource, /import MarkdownToolbar from '\.\/MarkdownToolbar';/);
  assert.match(editorSource, /interface EditorProps[\s\S]*?markdownSidebarMode: 'files' \| 'outline'/);
  assert.match(editorSource, /const showMarkdownToolbar = activeTab\?\.language === 'markdown';/);
  assert.match(editorSource, /showMarkdownToolbar\s*&&\s*\([\s\S]*?<MarkdownToolbar/);
  assert.match(editorSource, /sidebarMode=\{markdownSidebarMode\}/);
  assert.match(editorSource, /onSidebarModeChange=\{onMarkdownSidebarModeChange\}/);
  assert.match(editorSource, /const \[markdownViewMode, setMarkdownViewMode\] = useState<'code' \| 'preview'>/);
  assert.match(editorSource, /viewMode=\{markdownViewMode\}/);
  assert.match(editorSource, /onViewModeChange=\{handleMarkdownViewModeChange\}/);
  assert.match(editorSource, /localStorage\.setItem\('markdownViewMode', mode\)/);
  assert.match(editorSource, /markdownPreviewMode && <MarkdownPreview content=\{activeTab\?\.content \?\? ''\} \/>/);
  assert.doesNotMatch(editorSource, /markdownLivePreview|livePreviewEnabled|实时预览/);
  assert.equal(existsSync(new URL('../src/utils/markdownLivePreview.ts', import.meta.url)), false);
});

test('Markdown toolbar exposes sidebar modes and code/preview toggle', () => {
  assert.match(toolbarSource, /import FocusSafeButton from '\.\/ui\/FocusSafeButton';/);
  assert.match(toolbarSource, />\s*MARKDOWN\s*</);
  assert.equal((toolbarSource.match(/<FocusSafeButton\b/g) ?? []).length, 4);
  assert.equal((toolbarSource.match(/restoreFocus="editor"/g) ?? []).length, 4);
  assert.match(toolbarSource, /onSidebarModeChange\('files'\)/);
  assert.match(toolbarSource, /onSidebarModeChange\('outline'\)/);
  assert.match(toolbarSource, /onViewModeChange\('code'\)/);
  assert.match(toolbarSource, /onViewModeChange\('preview'\)/);
  assert.match(toolbarSource, /aria-pressed=\{sidebarMode === 'files'\}/);
  assert.match(toolbarSource, /aria-pressed=\{sidebarMode === 'outline'\}/);
  assert.match(toolbarSource, /aria-pressed=\{viewMode === 'code'\}/);
  assert.match(toolbarSource, /aria-pressed=\{viewMode === 'preview'\}/);
  assert.match(toolbarSource, />文件树</);
  assert.match(toolbarSource, />Outline</);
  assert.match(toolbarSource, />代码</);
  assert.match(toolbarSource, />预览</);
  assert.match(toolbarSource, />\s*MARKDOWN\s*<[\s\S]*?>文件树<[\s\S]*?>Outline<[\s\S]*?>代码<[\s\S]*?>预览</);
  assert.doesNotMatch(toolbarSource, /实时预览|全屏|分栏/);
});

test('status bar no longer owns the Markdown live-preview action', () => {
  assert.doesNotMatch(statusBarSource, /\bEye(?:Off)?\b/);
  assert.doesNotMatch(statusBarSource, /markdownLivePreview/);
  assert.doesNotMatch(statusBarSource, />实时预览</);
});
