import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readSource = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const cryptoTool = readSource('src/components/CryptoTool.tsx');
const cryptoTools = readSource('src/tools/cryptoTools.ts');
const toolbar = readSource('src/components/CommonToolsToolbar.tsx');
const page = readSource('src/components/CommonToolsPage.tsx');

test('crypto tool is a distinct local ToolTab workspace', () => {
  assert.match(toolbar, /id: 'crypto', label: '编码与加密'/);
  assert.match(toolbar, /Base64、摘要与 AES-GCM 本地处理/);
  assert.match(page, /tab\.state\.activeTool === 'crypto'/);
  assert.match(page, /<CryptoTool/);
  assert.match(cryptoTool, /仅本地处理/);
  assert.match(cryptoTool, /关闭工具 Tab 后不可恢复/);
});

test('crypto UI separates encodings, one-way digests, and AES-GCM', () => {
  for (const label of ['Base64', 'Base64URL', 'Hex', 'URL 编码', 'SHA-256', 'SHA-384', 'SHA-512', 'AES-GCM-256']) {
    assert.match(cryptoTool, new RegExp(label));
  }
  assert.match(cryptoTool, /摘要不可解密/);
  assert.match(cryptoTool, /PBKDF2-HMAC-SHA-256/);
  assert.match(cryptoTool, /createCryptoState/);
});

test('crypto input and result surfaces stay aligned and follow the active theme', () => {
  assert.match(
    cryptoTool,
    /mb-1\.5 flex h-7 items-center text-xs font-semibold[^"]+">\{inputLabel\}/,
  );
  assert.match(
    cryptoTool,
    /mb-1\.5 flex h-7 items-center justify-between gap-3/,
  );
  assert.match(
    cryptoTool,
    /bg-gray-50[^"]+text-gray-900[^"]+dark:bg-\[#111827\][^"]+dark:text-slate-100/,
  );
});

test('crypto implementation uses browser crypto locally and keeps a versioned envelope', () => {
  assert.match(cryptoTools, /globalThis\.crypto/);
  assert.match(cryptoTools, /AES-GCM/);
  assert.match(cryptoTools, /PBKDF2_ITERATIONS = 600_000/);
  assert.match(cryptoTools, /CRYPTO_ENVELOPE_VERSION = 1/);
  assert.doesNotMatch(cryptoTools, /fetch\s*\(/);
  assert.doesNotMatch(cryptoTools, /invoke\s*\(/);
  assert.doesNotMatch(cryptoTool, /localStorage|sessionStorage|dangerouslySetInnerHTML/);
});
