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

test('JSON toolbar exposes formatting and whole-document actions', () => {
  for (const label of ['格式化', '深度解析', '折叠全部', '展开全部', '转义 JSON', '去除转义', '压缩并复制']) {
    assert.match(toolbarSource, new RegExp(`>${label}<`));
  }
  assert.match(toolbarSource, /data-json-action="format"/);
  assert.match(toolbarSource, /onFormat: \(\) => void/);
  assert.match(toolbarSource, /role="status"/);
});

test('JSON toolbar keeps hover feedback while moving directly between action buttons', () => {
  assert.match(toolbarSource, /onPointerMove=\{handlePointerMove\}/);
  assert.match(toolbarSource, /onPointerLeave=\{\(\) => setHoveredAction\(null\)\}/);
  assert.match(toolbarSource, /closest<HTMLButtonElement>\('\[data-json-action\]'\)/);
  assert.match(toolbarSource, /hoveredAction === action/);
  assert.match(toolbarSource, /const hoveredButtonClass = 'bg-secondary text-foreground';/);
});

test('JSON toolbar actions run on primary pointer down without losing keyboard activation', () => {
  assert.match(toolbarSource, /import FocusSafeButton from '\.\/ui\/FocusSafeButton';/);
  assert.equal((toolbarSource.match(/<FocusSafeButton\b/g) ?? []).length, 7);
  assert.doesNotMatch(toolbarSource, /<button[^>]*onClick=\{on(?:Format|DeepParse|FoldAll|UnfoldAll|Escape|Unescape|CompactCopy)\}/);
});

test('JSON formatting uses token-level jsonc formatting with the editor tab size', () => {
  assert.match(editorSource, /onFormat=\{\(\) => replaceWholeDocument\(formatJsonDocument, '格式化完成'\)\}/);
  assert.match(editorSource, /formatJson\(source, tabSize\)/);
  assert.match(editorSource, /已格式化，但 \$\{location\} 有语法错误/);
});

test('JSON editor reports syntax issues inline while keeping tolerant formatting', () => {
  assert.match(editorSource, /import \{ lintKeymap, linter \} from '@codemirror\/lint';/);
  assert.match(editorSource, /const jsonLintSource = \(view: EditorView\) => \{/);
  assert.match(editorSource, /findJsonIssues\(doc\.toString\(\)\)/);
  assert.match(editorSource, /linter\(jsonLintSource, \{ delay: 250 \}\)/);
  assert.match(editorSource, /jsonLintComp\.current\.of\(activeTab\.language === 'json' \? \[jsonLinterExtension\] : \[\]\)/);
  assert.match(editorSource, /jsonLintComp\.current\.reconfigure\(/);
});

test('editor applies JSON transformations as whole-document transactions', () => {
  assert.match(editorSource, /changes:\s*\{\s*from:\s*0,\s*to:\s*view\.state\.doc\.length,\s*insert:\s*nextContent/);
  assert.match(editorSource, /Transaction\.userEvent\.of\('input\.json-tool'\)/);
  assert.match(editorSource, /navigator\.clipboard\.writeText\(compactJson/);
  assert.match(editorSource, /foldAll\(view\)/);
  assert.match(editorSource, /unfoldAll\(view\)/);
});
