import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readSource = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const requestTool = readSource('src/components/HttpRequestTool.tsx');
const requestClient = readSource('src/tools/httpClient.ts');
const toolbar = readSource('src/components/CommonToolsToolbar.tsx');
const page = readSource('src/components/CommonToolsPage.tsx');

test('HTTP request tool imports cURL but only sends after an explicit action', () => {
  assert.match(requestTool, /parseCurlCommand/);
  assert.match(requestTool, /createHttpDraftFromCurl/);
  assert.match(requestTool, /应用导入/);
  assert.match(requestTool, /不会自动发送/);
  assert.match(requestTool, /sendHttpRequest/);
  assert.match(requestTool, /请求、凭据和响应仅保留在当前工具 Tab 内存中/);
  assert.doesNotMatch(requestTool, /fetch\s*\(/);
  assert.match(requestClient, /invoke<HttpResponseData>\('http_request_send'/);
});

test('HTTP request tool exposes request construction and bounded response review', () => {
  for (const label of ['Params', 'Headers', 'Body', '跟随重定向（最多 5 次）', '响应预览最多 5 MB']) {
    assert.match(requestTool, new RegExp(label));
  }
  assert.match(requestTool, /HTTP 请求配置/);
  assert.match(requestTool, /HTTP 响应内容/);
  assert.match(requestTool, /二进制响应/);
  assert.match(requestTool, /prepareJsonPresentation/);
  assert.doesNotMatch(requestTool, /dangerouslySetInnerHTML/);
});

test('HTTP request is a distinct network tool rather than a semantic change to cURL parsing', () => {
  assert.match(toolbar, /id: 'http', label: 'HTTP 请求'/);
  assert.match(toolbar, /显式联网请求/);
  assert.match(page, /tab\.state\.activeTool === 'http'/);
  assert.match(page, /<HttpRequestTool/);
  assert.match(page, /不发送请求/);
});
