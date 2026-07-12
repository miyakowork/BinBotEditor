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
