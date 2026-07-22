import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath) {
  const url = new URL(`../${relativePath}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const pageSource = readSource('src/components/CommonToolsPage.tsx');
const statusSource = readSource('src/components/ToolStatusBar.tsx');
const copySource = readSource('src/utils/copyText.ts');

test('common tools page switches among three local-only tools', () => {
  assert.match(pageSource, /activeTool/);
  assert.match(pageSource, /label: '时间戳转换'/);
  assert.match(pageSource, /label: '时间格式化'/);
  assert.match(pageSource, /label: 'cURL 解析'/);
  assert.match(pageSource, /updateToolTabState\(tab\.id/);
  assert.match(pageSource, /parseTimestamp/);
  assert.match(pageSource, /formatDateTime/);
  assert.match(pageSource, /parseCurlCommand/);
  assert.match(pageSource, /useDeferredValue\(tab\.state\.curlInput\)/);
});

test('common tools page exposes structured results and never executes cURL', () => {
  assert.match(pageSource, /label="Method"/);
  assert.match(pageSource, /label="URL"/);
  assert.match(pageSource, /label="Query"/);
  assert.match(pageSource, /label="Headers"/);
  assert.match(pageSource, /label="Body"/);
  assert.doesNotMatch(pageSource, /fetch\s*\(/);
  assert.doesNotMatch(pageSource, /invoke\s*\(/);
  assert.doesNotMatch(pageSource, /<button\b/);
});

test('copy helper is quiet and reports clipboard success', () => {
  assert.match(copySource, /navigator\.clipboard\.writeText\(text\)/);
  assert.match(copySource, /Promise<boolean>/);
  assert.doesNotMatch(copySource, /console\./);
});

test('tool status bar explains the in-memory privacy boundary', () => {
  assert.match(statusSource, /本地工具/);
  assert.match(statusSource, /输入不会保存/);
});
