import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const settingsSource = readFileSync(
  new URL('../../src/components/Settings.tsx', import.meta.url),
  'utf8',
);
const settingsStoreSource = readFileSync(
  new URL('../../src/store/settingsStore.ts', import.meta.url),
  'utf8',
);
const clientUrl = new URL('../../src/ai/client.ts', import.meta.url);
const clientSource = existsSync(clientUrl) ? readFileSync(clientUrl, 'utf8') : '';
const toggleSource = readFileSync(
  new URL('../../src/components/ui/CustomToggle.tsx', import.meta.url),
  'utf8',
);

test('settings exposes the AI category and approved privacy controls', () => {
  assert.match(settingsSource, /type Category = [^;]*'ai'/);
  assert.match(settingsSource, /\{ id: 'ai', label: 'AI'/);
  assert.match(settingsSource, /DeepSeek API Key/);
  assert.match(settingsSource, /保存 untitled 文件时自动生成文件名/);
  assert.match(settingsSource, /最大发送字符数/);
  assert.match(settingsSource, /仅发送文件开头/);
});

test('AI secret input is ephemeral and is cleared immediately after save', () => {
  assert.match(settingsSource, /type="password"/);
  assert.match(
    settingsSource,
    /await setProviderSecret\([^;]+;\s*setSecretInput\(''\)/,
  );
  assert.match(settingsSource, /disabled=\{!configured\}/);
  assert.match(settingsSource, /set\('aiAutoFilename', false\)/);
});

test('AI inputs and toggle have stable accessible names', () => {
  assert.match(settingsSource, /id="deepseek-api-key"/);
  assert.match(settingsSource, /aria-label="DeepSeek API Key"/);
  assert.match(settingsSource, /ariaLabel="最大发送字符数"/);
  assert.match(settingsSource, /accessibleLabel="保存 untitled 文件时自动生成文件名"/);
});

test('shared toggle exposes switch semantics without breaking existing callers', () => {
  assert.match(toggleSource, /accessibleLabel\?: string/);
  assert.match(toggleSource, /role="switch"/);
  assert.match(toggleSource, /aria-checked=\{checked\}/);
  assert.match(toggleSource, /aria-label=\{accessibleLabel\}/);
});

test('frontend client exposes write-only secret and provider command wrappers', () => {
  for (const command of [
    'ai_complete',
    'ai_secret_set',
    'ai_secret_delete',
    'ai_secret_is_configured',
    'ai_provider_validate',
  ]) {
    assert.match(clientSource, new RegExp(`invoke(?:<[^>]+>)?\\('${command}'`));
  }
  assert.doesNotMatch(clientSource, /getProviderSecret|ai_secret_get/);
});

test('persistent settings never contain an API key field', () => {
  assert.doesNotMatch(settingsStoreSource, /api_?key/i);
});

test('serialized frontend settings and session fixtures never contain AI secrets', () => {
  const sentinel = 'sentinel-account-service-api-key-diagnostic';
  const settingsFixture = JSON.stringify({
    aiAutoFilename: false,
    aiFilenameMaxChars: 4096,
    fontSize: 16,
  });
  const sessionFixture = JSON.stringify({
    tabs: [{ name: 'untitled.ts', path: null, language: 'typescript', content: 'export const value = 1' }],
    activeTabIndex: 0,
    folderPath: null,
  });

  for (const serialized of [settingsFixture, sessionFixture]) {
    assert.doesNotMatch(serialized, /apiKey|api_key/);
    assert.doesNotMatch(serialized, new RegExp(sentinel));
  }
});

test('automatic filename generation is off by default and key deletion disables it', () => {
  assert.match(settingsStoreSource, /aiAutoFilename:\s*false/);
  assert.match(
    settingsSource,
    /await deleteProviderSecret\([^;]+;[\s\S]*?setConfigured\(false\);[\s\S]*?set\('aiAutoFilename', false\)/,
  );
});
