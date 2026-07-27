import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSource(relativePath) {
  const url = new URL(`../${relativePath}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
}

const pageSource = readSource('src/components/CommonToolsPage.tsx');
const toolbarSource = readSource('src/components/CommonToolsToolbar.tsx');
const statusSource = readSource('src/components/ToolStatusBar.tsx');
const copySource = readSource('src/utils/copyText.ts');

test('common tools page switches between redesigned time and cURL workspaces', () => {
  assert.match(pageSource, /activeTool/);
  assert.match(pageSource, /<CommonToolsToolbar/);
  assert.doesNotMatch(pageSource, /<nav\b/);
  assert.match(pageSource, /updateToolTabState\(tab\.id/);
  assert.match(pageSource, /convertTime/);
  assert.match(pageSource, /parseCurlCommand/);
  assert.match(pageSource, /useDeferredValue\(tab\.state\.curlInput\)/);
  assert.match(pageSource, /<TranslationTool tab=\{tab\} update=\{update\}/);
  assert.match(pageSource, /<CryptoTool tab=\{tab\} update=\{update\}/);
});

test('tool selection uses the same compact horizontal mode as editor toolbars', () => {
  assert.match(toolbarSource, /role="toolbar"/);
  assert.match(toolbarSource, />TOOLS</);
  assert.match(toolbarSource, /label: '时间工具'/);
  assert.match(toolbarSource, /label: 'cURL 解析'/);
  assert.doesNotMatch(toolbarSource, /label: '时间戳转换'/);
  assert.doesNotMatch(toolbarSource, /label: '时间格式化'/);
  assert.match(toolbarSource, /aria-pressed=\{activeTool === id\}/);
  assert.match(toolbarSource, /id: 'translation'/);
  assert.match(toolbarSource, /id: 'crypto', label: '编码与加密'/);
  assert.match(toolbarSource, /FocusSafeButton/);
  assert.doesNotMatch(toolbarSource, /<button\b/);
});

test('tool privacy label distinguishes AI translation from local-only tools', () => {
  assert.match(toolbarSource, /activeTool === 'translation'/);
  assert.match(toolbarSource, /AI 联网处理/);
  assert.match(toolbarSource, /仅本地处理/);
  assert.match(toolbarSource, /使用自备 API Key 的 AI 翻译/);
  assert.match(statusSource, /activeTool === 'translation'/);
  assert.match(statusSource, /AI 翻译/);
  assert.match(statusSource, /输入不会保存/);
});

test('time workspace shares one input and exposes all common representations', () => {
  assert.match(pageSource, /tab\.state\.timeInput/);
  assert.match(pageSource, /格式化时间/);
  assert.match(pageSource, /yyyy-MM-dd HH:mm:ss/);
  assert.match(pageSource, /Unix 秒/);
  assert.match(pageSource, /Unix 毫秒/);
  assert.match(pageSource, /本地时间/);
  assert.match(pageSource, /UTC \/ ISO/);
  assert.match(pageSource, /使用当前时间/);
  assert.doesNotMatch(pageSource, /tab\.state\.timestampInput/);
  assert.doesNotMatch(pageSource, /tab\.state\.dateTimeInput/);
});

test('time workspace exposes local calendar boundary shortcuts', () => {
  assert.match(pageSource, /getTimeShortcutValue/);
  assert.match(pageSource, /快捷时间/);
  for (const label of ['今天开始', '今天结束', '昨天开始', '昨天结束', '本周开始', '本周结束', '本月开始', '本月结束']) {
    assert.match(pageSource, new RegExp(label));
  }
  assert.match(pageSource, /按设备本地时间，周一为每周开始/);
});

test('cURL workspace uses a full-width command deck with segmented structured output', () => {
  assert.match(pageSource, /aria-label="cURL 解析结果分区"/);
  assert.match(pageSource, /curlSection/);
  assert.match(pageSource, /请求概览/);
  assert.match(pageSource, /查询参数/);
  assert.match(pageSource, /请求头/);
  assert.match(pageSource, /请求体/);
  assert.match(pageSource, /复制完整 JSON/);
  assert.doesNotMatch(pageSource, /xl:grid-cols-\[minmax\(20rem/);
});

test('cURL command input deck follows the light and dark application themes', () => {
  assert.match(
    pageSource,
    /border-gray-100[^"]*bg-white[^"]*text-gray-900[^"]*dark:border-white\/10[^"]*dark:bg-\[#17161d\][^"]*dark:text-white/,
  );
  assert.match(pageSource, /bg-white dark:bg-\[#17161d\] p-4 sm:p-5/);
  assert.match(
    pageSource,
    /border-gray-200 bg-gray-50[\s\S]*?text-gray-900[\s\S]*?dark:border-white\/10 dark:bg-black\/20 dark:text-gray-100/,
  );
});

test('cURL JSON body is formatted and syntax highlighted without unsafe HTML', () => {
  assert.match(pageSource, /prepareJsonPresentation/);
  assert.match(pageSource, /JSON · 已格式化/);
  assert.match(pageSource, /JsonCodeBlock/);
  assert.doesNotMatch(pageSource, /dangerouslySetInnerHTML/);
});

test('common tools page exposes structured results and never executes cURL', () => {
  assert.match(pageSource, /label="Method"/);
  assert.match(pageSource, /label="URL"/);
  assert.match(pageSource, /id: 'query', label: 'Query'/);
  assert.match(pageSource, /id: 'headers', label: 'Headers'/);
  assert.match(pageSource, /id: 'body', label: 'Body'/);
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
