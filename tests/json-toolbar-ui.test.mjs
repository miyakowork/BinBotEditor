import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);
const toolbarSource = readFileSync(
  new URL('../src/components/JsonToolbar.tsx', import.meta.url),
  'utf8',
);

test('editor shows the JSON toolbar for strict files or pathless tabs detected as JSON', () => {
  assert.match(
    editorSource,
    /shouldShowJsonTools\(\s*activeTab\?\.path[^)]*activeTab\?\.name[^)]*activeTab\?\.language/,
  );
  assert.match(editorSource, /showJsonToolbar\s*&&\s*\(/);
  assert.match(editorSource, /<JsonToolbar/);
});

test('JSON toolbar exposes all requested whole-document actions', () => {
  assert.match(toolbarSource, /formatting \? '正在格式化…' : '格式化'/);
  for (const label of ['深度解析', '折叠全部', '展开全部', '转义 JSON', '去除转义', '压缩并复制']) {
    assert.match(toolbarSource, new RegExp(`>${label}<`));
  }
  assert.match(toolbarSource, /data-json-action="format"[^]*?>深度解析</);
  assert.match(toolbarSource, /role="status"/);
});

test('JSON toolbar keeps hover feedback while moving directly between action buttons', () => {
  assert.match(toolbarSource, /onPointerMove=\{handlePointerMove\}/);
  assert.match(toolbarSource, /onPointerLeave=\{\(\) => setHoveredAction\(null\)\}/);
  assert.match(toolbarSource, /closest<HTMLButtonElement>\('\[data-json-action\]'\)/);
  assert.match(toolbarSource, /hoveredAction === action/);
  assert.match(toolbarSource, /bg-amber-100 text-amber-900 dark:bg-amber-400\/15 dark:text-amber-200/);
});

test('JSON toolbar actions run on primary pointer down without losing keyboard activation', () => {
  assert.match(toolbarSource, /import FocusSafeButton from '\.\/ui\/FocusSafeButton';/);
  assert.equal((toolbarSource.match(/<FocusSafeButton\b/g) ?? []).length, 7);
  assert.doesNotMatch(toolbarSource, /<button[^>]*onClick=\{on(?:Format|DeepParse|FoldAll|UnfoldAll|Escape|Unescape|CompactCopy)\}/);
});

test('editor applies JSON transformations as whole-document transactions', () => {
  assert.match(editorSource, /changes:\s*\{\s*from:\s*0,\s*to:\s*view\.state\.doc\.length,\s*insert:\s*nextContent/);
  assert.match(editorSource, /Transaction\.userEvent\.of\('input\.json-tool'\)/);
  assert.match(editorSource, /navigator\.clipboard\.writeText\(compactJson/);
  assert.match(editorSource, /foldAll\(view\)/);
  assert.match(editorSource, /unfoldAll\(view\)/);
});

test('JSON toolbar formatting reuses the formatter but always targets the whole file', () => {
  assert.match(toolbarSource, /onFormat: \(\) => void/);
  assert.match(toolbarSource, /formatting: boolean/);
  assert.match(editorSource, /onFormat=\{\(\) => void handleFormat\(true\)\}/);
  assert.match(editorSource, /formatting=\{isFormatting\}/);
  assert.match(editorSource, /wholeDocument\s*\?\s*undefined\s*:\s*selection\.from === selection\.to/);
  assert.match(editorSource, /tabWidth:\s*tabSize/);
});
