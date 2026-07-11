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

test('file-tree pointer interaction owns focus before opening a file', () => {
  const treeRow = fileTreeSource.match(/<div\s+[\s\S]*?onClick=\{handleClick\}[\s\S]*?>/)?.[0] ?? '';

  assert.match(treeRow, /data-file-tree-item/);
  assert.match(treeRow, /tabIndex=\{-1\}/);
  assert.match(
    treeRow,
    /onPointerDown=\{\(event\) => event\.currentTarget\.focus\(\{ preventScroll: true \}\)\}/,
  );
});

test('EditorView preserves file-tree focus but keeps other auto-focus paths', () => {
  assert.match(
    editorSource,
    /const focusIsInFileTree =[\s\S]*?document\.activeElement[\s\S]*?closest\('\[data-file-tree-item\]'\)/,
  );
  assert.match(editorSource, /if \(!focusIsInFileTree\) view\.focus\(\);/);

  const lineJumpEffect = editorSource.match(
    /\/\/ 搜索结果点击后跳转到指定行[\s\S]*?\}, \[pendingGoToLine, setPendingGoToLine\]\);/,
  )?.[0] ?? '';
  assert.match(lineJumpEffect, /view\.focus\(\);/);
});
