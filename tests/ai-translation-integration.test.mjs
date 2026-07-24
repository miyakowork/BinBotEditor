import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

const translationClient = readFileSync('src/tools/aiTranslation.ts', 'utf8');
const translationTool = readFileSync('src/components/TranslationTool.tsx', 'utf8');
const toolbar = readFileSync('src/components/CommonToolsToolbar.tsx', 'utf8');
const aiTypes = readFileSync('src-tauri/src/ai/types.rs', 'utf8');
const aiSecrets = readFileSync('src-tauri/src/ai/secrets.rs', 'utf8');
const rustApp = readFileSync('src-tauri/src/lib.rs', 'utf8');
const buildScript = readFileSync('src-tauri/build.rs', 'utf8');

test('translation uses the shared AI completion path and the selected Provider model', () => {
  assert.match(translationClient, /completeAi/);
  assert.match(translationClient, /capability: 'translation'/);
  assert.match(translationClient, /responseFormat: 'json_object'/);
  assert.match(translationTool, /ensureAiVaultUnlocked\(\)/);
  assert.match(translationTool, /settings\.aiProviderId/);
  assert.match(translationTool, /settings\.aiModelByProvider/);
  assert.doesNotMatch(translationTool, /appleTranslation|translateWithApple|Apple 翻译/);
});

test('translation requires a user API Key and exposes a direct AI settings action', () => {
  assert.match(translationTool, /not_configured/);
  assert.match(translationTool, /请先为当前 AI 服务商配置并验证 API Key/);
  assert.match(translationTool, /openSettings\('ai'\)/);
  assert.match(translationTool, /自备 API Key/);
  assert.match(translationTool, /内容将发送给/);
});

test('translation workspace keeps language selection and memory-only text actions', () => {
  assert.match(toolbar, /id: 'translation'/);
  assert.match(translationTool, /label: '自动检测'/);
  assert.match(translationTool, /ariaLabel="源语言"/);
  assert.match(translationTool, /ariaLabel="目标语言"/);
  assert.match(translationTool, /translationInput/);
  assert.match(translationTool, /translationOutput/);
  assert.match(translationTool, /event\.metaKey \|\| event\.ctrlKey/);
});

test('backend validates translation requests within dedicated safe bounds', () => {
  assert.match(aiTypes, /enum AiCapability \{[\s\S]*Translation/);
  assert.match(aiSecrets, /AiCapability::Translation/);
  assert.match(aiSecrets, /MAX_TRANSLATION_CONTENT_CHARS/);
  assert.match(aiSecrets, /MAX_TRANSLATION_OUTPUT_TOKENS/);
});

test('Apple Translation bridge is removed from runtime and release builds', () => {
  assert.doesNotMatch(rustApp, /mod translation|translation::/);
  assert.doesNotMatch(buildScript, /TranslationBridge|swiftc|build_translation_bridge/);
  assert.equal(existsSync('src-tauri/src/translation.rs'), false);
  assert.equal(existsSync('src-tauri/native/TranslationBridge.swift'), false);
  assert.equal(existsSync('src/tools/appleTranslation.ts'), false);
});
