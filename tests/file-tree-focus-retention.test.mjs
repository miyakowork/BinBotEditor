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
  const treeRow = fileTreeSource.match(/<div\s+[\s\S]*?onClick=\{handleClick\}[\s\S]*?>/)?.[0] ?? '';

  assert.match(treeRow, /data-focus-navigation-owner/);
  assert.match(treeRow, /tabIndex=\{-1\}/);
  assert.match(
    treeRow,
    /onPointerDown=\{\(event\) => \{\s*if \(event\.button === 0\) event\.currentTarget\.focus\(\{ preventScroll: true \}\);\s*\}\}/,
  );
});

test('EditorView preserves document-switcher focus but keeps other auto-focus paths', () => {
  assert.match(
    editorSource,
    /const focusShouldStayOutsideEditor =[\s\S]*?document\.activeElement[\s\S]*?closest\('\[data-focus-navigation-owner\]'\)/,
  );
  assert.match(editorSource, /if \(!focusShouldStayOutsideEditor\) view\.focus\(\);/);

  const lineJumpEffect = editorSource.match(
    /\/\/ 搜索结果点击后跳转到指定行[\s\S]*?\}, \[pendingGoToLine, setPendingGoToLine\]\);/,
  )?.[0] ?? '';
  assert.match(lineJumpEffect, /view\.focus\(\);/);
});

test('tab pointer interaction owns focus while switching documents', () => {
  const tab = tabBarSource.match(
    /<div\s+[\s\S]*?key=\{tab\.id\}[\s\S]*?onClick=\{\(\) => setActiveTab\(tab\.id\)\}[\s\S]*?>/,
  )?.[0] ?? '';

  assert.match(tab, /data-focus-navigation-owner/);
  assert.match(tab, /tabIndex=\{-1\}/);
  assert.match(
    tab,
    /onPointerDown=\{\(event\) => \{\s*if \(event\.button === 0\) event\.currentTarget\.focus\(\{ preventScroll: true \}\);\s*\}\}/,
  );
  assert.match(
    editorSource,
    /closest\('\[data-focus-navigation-owner\]'\)/,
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
    /const handleEditorPointerDownCapture = \(event: React\.PointerEvent<HTMLDivElement>\) => \{\s*if \(event\.button !== 0\) return;\s*const view = viewRef\.current;\s*\/\/ focus-policy: editor-pointer-capture[^\n]*\s*if \(view && !view\.hasFocus\) view\.focus\(\);\s*\};/,
  );
  assert.match(
    editorSource,
    /ref=\{hostRef\}\s+onPointerDownCapture=\{handleEditorPointerDownCapture\}/,
  );
});
