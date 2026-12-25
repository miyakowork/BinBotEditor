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
  assert.match(editorSource, /const showMarkdownToolbar = activeTab\?\.language === 'markdown';/);
  assert.match(editorSource, /showMarkdownToolbar\s*&&\s*<MarkdownToolbar/);
  assert.match(editorSource, /const \[markdownViewMode, setMarkdownViewMode\] = useState<'code' \| 'preview'>/);
  assert.match(editorSource, /import EditorViewSwitch from '\.\/EditorViewSwitch';/);
  assert.match(editorSource, /localStorage\.setItem\('markdownViewMode', mode\)/);
  assert.match(editorSource, /<MarkdownToolbar content=\{activeTab\?\.content \?\? ''\} \/>/);
  assert.match(editorSource, /markdownPreviewMode && <MarkdownPreview content=\{activeTab\?\.content \?\? ''\} \/>/);
  assert.match(editorSource, /showMarkdownToolbar && \(\s*<EditorViewSwitch\s+label="预览"\s+ariaLabel="预览模式"\s+checked=\{markdownPreviewMode\}[\s\S]*?onChange=\{\(preview\) => handleMarkdownViewModeChange\(preview \? 'preview' : 'code'\)\}/);
  assert.doesNotMatch(editorSource, /markdownLivePreview|livePreviewEnabled|实时预览|markdownSidebarMode|onMarkdownSidebarModeChange/);
  assert.equal(existsSync(new URL('../src/utils/markdownLivePreview.ts', import.meta.url)), false);
});

test('Markdown toolbar keeps only the plate and word count', () => {
  assert.match(toolbarSource, />\s*MARKDOWN\s*</);
  assert.match(toolbarSource, /词 · \{chars\.toLocaleString\('en-US'\)\} 字符/);
  assert.equal((toolbarSource.match(/<FocusSafeButton\b/g) ?? []).length, 0);
  assert.doesNotMatch(toolbarSource, /文件树|Outline|代码|预览|viewMode|onViewModeChange|onSidebarModeChange|sidebarMode|实时预览|全屏|分栏/);
});

test('source view toggles the existing persistent word-wrap setting without changing the document', () => {
  const tabBar = readSource('src/components/TabBar.tsx');
  assert.match(tabBar, /role="tablist"[\s\S]*?aria-label="新建标签页"[\s\S]*?id="editor-view-switches"/);
  assert.match(editorSource, /getElementById\('editor-view-switches'\)/);
  assert.match(editorSource, /!markdownPreviewMode && \(\s*<EditorViewSwitch\s+label="自动换行"\s+checked=\{wordWrap\}\s+onChange=\{\(checked\) => updateSetting\('wordWrap', checked\)\}/);
  assert.match(editorSource, /wordWrapComp\.current\.reconfigure\(wordWrap \? \[EditorView\.lineWrapping\] : \[\]\)/);
});

test('preview and word wrap share the same focus-safe, accessible switch', () => {
  const switchSource = readSource('src/components/EditorViewSwitch.tsx');
  assert.match(switchSource, /import FocusSafeButton from '\.\/ui\/FocusSafeButton';/);
  assert.match(switchSource, /role="switch"/);
  assert.match(switchSource, /aria-checked=\{checked\}/);
  assert.match(switchSource, /aria-label=\{ariaLabel\}/);
  assert.match(switchSource, /onClick=\{\(\) => onChange\(!checked\)\}/);
  assert.match(switchSource, />\{label\}</);
  assert.doesNotMatch(switchSource, /\babsolute\b/);
  assert.match(switchSource, /duration-\[140ms\] ease-\[var\(--ease-spring\)\]/);
  assert.match(switchSource, /border-primary bg-primary/);
  assert.match(switchSource, /translate-x-\[15px\] bg-primary-foreground/);
  assert.doesNotMatch(switchSource, /<button\b|onFocus|autoFocus/);
});

test('status bar no longer owns the Markdown live-preview action', () => {
  assert.doesNotMatch(statusBarSource, /\bEye(?:Off)?\b/);
  assert.doesNotMatch(statusBarSource, /markdownLivePreview/);
  assert.doesNotMatch(statusBarSource, />实时预览</);
});
