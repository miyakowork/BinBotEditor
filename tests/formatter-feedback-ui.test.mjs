import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const readOptional = (path) => {
  try {
    return read(path);
  } catch {
    return '';
  }
};

const editorSource = read('src/components/Editor.tsx');
const toolbarSource = read('src/components/JsonToolbar.tsx');
const statusSource = readOptional('src/components/FormatterStatus.tsx');

test('Editor publishes visible formatter progress and settled feedback', () => {
  assert.match(editorSource, /setFormatStatus\(\{ tone: 'progress', message: '正在格式化…' \}\)/);
  assert.match(editorSource, /message: result\.edits\.length > 0 \? '格式化完成' : '内容已是规范格式'/);
  assert.match(editorSource, /formatErrorMessage\(error\)/);
  assert.match(editorSource, /<FormatterStatus status=\{formatStatus\}/);
  assert.match(statusSource, /role="status"/);
  assert.match(statusSource, /aria-live="polite"/);
});

test('advertised format shortcut invokes the same current format action', () => {
  assert.match(editorSource, /window\.addEventListener\('keydown',[\s\S]*?true\)/);
  assert.match(editorSource, /event\.code === 'KeyF'[\s\S]*?event\.altKey[\s\S]*?event\.shiftKey/);
  assert.match(editorSource, /if \(!viewRef\.current\?\.hasFocus\) return;/);
  assert.match(editorSource, /formatActionRef\.current\(false\)/);
  assert.match(editorSource, /格式化（当前语言暂不支持）/);
});

test('JSON toolbar exposes a disabled visible formatting state', () => {
  assert.match(toolbarSource, /formatting: boolean/);
  assert.match(toolbarSource, /disabled=\{formatting\}/);
  assert.match(toolbarSource, /formatting \? '正在格式化…' : '格式化'/);
  assert.match(editorSource, /formatting=\{isFormatting\}/);
});
