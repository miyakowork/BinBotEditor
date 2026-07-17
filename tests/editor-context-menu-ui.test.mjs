import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);

test('editor renders the shared context menu with required commands', () => {
  assert.match(source, /import ContextMenu, \{[^}]*MenuItem[^}]*\} from '\.\/ContextMenu'/);
  assert.match(source, /label: formatLabel[\s\S]*?separator: true[\s\S]*?label: '剪切'[\s\S]*?label: '复制'[\s\S]*?label: '粘贴'/);
  assert.match(source, /'格式化（当前语言暂不支持）'/);
  assert.match(source, /onContextMenu=\{handleContextMenu\}/);
  assert.match(source, /<ContextMenu[\s\S]*?items=\{menuItems\}/);
});

test('clipboard handlers guard destructive edits and restore editor focus', () => {
  assert.match(source, /await navigator\.clipboard\.writeText\(selectedText\)[\s\S]*?view\.dispatch/);
  assert.match(source, /const handlePaste[\s\S]*?const selection = view\.state\.selection\.main;\s*if \(selection\.from === selection\.to\) return;[\s\S]*?navigator\.clipboard\.readText\(\)/);
  assert.match(source, /await navigator\.clipboard\.readText\(\)[\s\S]*?replacementForSelection/);
  assert.match(source, /catch \(error\)[\s\S]*?console\.error/);
  assert.match(source, /finally[\s\S]*?view\.focus\(\)/);
});

test('format handler captures and validates asynchronous editor state', () => {
  assert.match(source, /await formatSource\(/);
  assert.match(source, /isFormatResultCurrent\(start, current\)/);
  assert.match(source, /view\.dispatch\(\{[\s\S]*?changes: result\.edits/);
  assert.match(source, /Transaction\.userEvent\.of\('input\.format'\)/);
});
