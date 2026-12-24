import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fileTreeSource = readFileSync(
  new URL('../src/components/FileTree.tsx', import.meta.url),
  'utf8',
);
const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);
const tabBarSource = readFileSync(
  new URL('../src/components/TabBar.tsx', import.meta.url),
  'utf8',
);
const outlineSource = readFileSync(
  new URL('../src/components/MarkdownOutline.tsx', import.meta.url),
  'utf8',
);
const searchSource = readFileSync(
  new URL('../src/components/GlobalSearch.tsx', import.meta.url),
  'utf8',
);

test('file-tree pointer interaction owns focus before opening a file', () => {
  assert.match(fileTreeSource, /import FocusSafeNavigationItem/);
  assert.match(fileTreeSource, /<FocusSafeNavigationItem[\s\S]*?role="treeitem"[\s\S]*?onClick=\{handleClick\}/);
  assert.match(fileTreeSource, /tabIndex=\{isActive \? 0 : -1\}/);
});

test('file-tree active background spans the full row without centering its contents', () => {
  const treeItem = fileTreeSource.match(
    /<FocusSafeNavigationItem[\s\S]*?role="treeitem"[\s\S]*?<\/FocusSafeNavigationItem>/,
  )?.[0] ?? '';

  assert.match(treeItem, /className=\{`[^`]*\bw-full\b[^`]*\btext-left\b[^`]*`\}/);
  assert.match(treeItem, /isActive[\s\S]*?'bg-accent text-accent-foreground/);
});

test('file-tree rows keep a comfortable 28px minimum height', () => {
  const treeItem = fileTreeSource.match(
    /<FocusSafeNavigationItem[\s\S]*?role="treeitem"[\s\S]*?<\/FocusSafeNavigationItem>/,
  )?.[0] ?? '';

  assert.match(treeItem, /className=\{`[^`]*\bmin-h-7\b[^`]*`\}/);
});

test('file-tree row backgrounds keep 6px of vertical space around their labels', () => {
  const treeItem = fileTreeSource.match(
    /<FocusSafeNavigationItem[\s\S]*?role="treeitem"[\s\S]*?<\/FocusSafeNavigationItem>/,
  )?.[0] ?? '';

  assert.match(treeItem, /className=\{`[^`]*\bpy-1\.5\b[^`]*`\}/);
});

test('EditorView preserves document-switcher focus but keeps other auto-focus paths', () => {
  assert.match(
    editorSource,
    /const focusShouldStayOutsideEditor =[\s\S]*?document\.activeElement[\s\S]*?closest\('\[data-focus-navigation-owner\]'\)/,
  );
  assert.match(editorSource, /if \(!focusShouldStayOutsideEditor\) view\.focus\(\);/);

  const lineJumpEffect = editorSource.match(
    /\/\/ 搜索结果点击后跳转到指定行[\s\S]*?\}, \[pendingGoToLine, pendingGoToColumn, pendingGoToTabId, activeTabId, mainWindowShown, markdownPreviewMode, setPendingGoToLine\]\);/,
  )?.[0] ?? '';
  assert.match(lineJumpEffect, /view\.focus\(\);/);
  assert.match(lineJumpEffect, /if \(pendingGoToTabId !== activeTabId\) \{\s*setPendingGoToLine\(null\);\s*return;/);
  assert.match(lineJumpEffect, /if \(markdownPreviewMode\) \{\s*setMarkdownViewMode\('code'\);/);
});

test('tab pointer interaction owns focus while switching documents', () => {
  assert.match(tabBarSource, /role="tablist"/);
  assert.match(tabBarSource, /role="tab"/);
  assert.match(tabBarSource, /aria-selected=\{isActive\}/);
  assert.match(tabBarSource, /tabIndex=\{isActive \? 0 : -1\}/);
  assert.match(tabBarSource, /<FocusSafeNavigationItem/);
  assert.match(tabBarSource, /import FocusSafeNavigationItem/);
  assert.match(tabBarSource, /tabButtons\[nextIndex\]\.focus\(\{ preventScroll: true \}\)/);
  assert.doesNotMatch(tabBarSource, /role="tab"[\s\S]*?<FocusSafeButton[\s\S]*?<\/button>[\s\S]*?<\/button>/);
  assert.match(
    editorSource,
    /closest\('\[data-focus-navigation-owner\]'\)/,
  );
});

test('tab switch action owns all tab spacing outside the close button', () => {
  assert.doesNotMatch(
    tabBarSource,
    /className=\{`group relative flex items-center gap-1\.5 pl-3 pr-2 h-full/,
  );
  assert.match(
    tabBarSource,
    /className="flex h-full min-w-0 flex-1 items-center gap-1\.5 bg-transparent pl-3 pr-1\.5 text-left"/,
  );
  assert.match(
    tabBarSource,
    /aria-label=\{`关闭 \$\{tab\.name\}`\}[\s\S]*?className="mr-1\.5 shrink-0 flex items-center/,
  );
});

test('outline and search navigation buttons own focus consistently', () => {
  assert.match(outlineSource, /import FocusSafeNavigationItem from '\.\/ui\/FocusSafeNavigationItem';/);
  assert.match(
    outlineSource,
    /<FocusSafeNavigationItem[\s\S]*?onClick=\{\(\) => setPendingGoToLine\(item\.line\)\}/,
  );

  assert.match(searchSource, /import FocusSafeNavigationItem from '\.\/ui\/FocusSafeNavigationItem';/);
  assert.match(
    searchSource,
    /<FocusSafeNavigationItem[\s\S]*?onClick=\{\(\) => toggleCollapse\(filePath\)\}/,
  );
  assert.match(
    searchSource,
    /<FocusSafeNavigationItem[\s\S]*?onClick=\{\(\) => handleResultClick\(item\)\}/,
  );
});

test('editor host restores CodeMirror focus during pointer capture before mousedown', () => {
  assert.match(
    editorSource,
    /const handleEditorPointerDownCapture = \(event: React\.PointerEvent<HTMLDivElement>\) => \{\s*if \(event\.button !== 0\) return;\s*if \(event\.target instanceof Element && event\.target\.closest\('\.binbot-search-panel-host'\)\) return;\s*const view = viewRef\.current;\s*\/\/ focus-policy: editor-pointer-capture[^\n]*\s*if \(view && !view\.hasFocus\) view\.focus\(\);\s*\};/,
  );
  assert.match(
    editorSource,
    /ref=\{hostRef\}\s+onPointerDownCapture=\{handleEditorPointerDownCapture\}/,
  );
});
