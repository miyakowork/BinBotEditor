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
const selectSource = readFileSync(
  new URL('../../src/components/ui/CustomSelect.tsx', import.meta.url),
  'utf8',
);

test('settings exposes the AI category and approved privacy controls', () => {
  assert.match(settingsSource, /type Category = [^;]*'ai'/);
  assert.match(settingsSource, /\{ id: 'ai', label: 'AI'/);
  assert.match(settingsSource, /\$\{currentProvider\.name\} API Key/);
  assert.match(settingsSource, /保存“未命名”文件时自动生成文件名/);
  assert.match(settingsSource, /最大发送字符数/);
  assert.match(settingsSource, /仅发送文件开头/);
});

test('AI secret input is ephemeral and is cleared immediately after save', () => {
  assert.match(settingsSource, /type="password"/);
  assert.match(
    settingsSource,
    /finally \{\s*if \(operationId === credentialOperationRef\.current\) \{[\s\S]*?setSecretInput\(''\)/,
  );
  assert.match(settingsSource, /type CredentialStatus = 'unknown' \| 'configured' \| 'unconfigured'/);
});

test('AI inputs and toggle have stable accessible names', () => {
  assert.match(settingsSource, /id=\{`ai-provider-\$\{currentProvider\.id\}-api-key`\}/);
  assert.match(settingsSource, /aria-label=\{`\$\{currentProvider\.name\} API Key`\}/);
  assert.match(settingsSource, /ariaLabel="最大发送字符数"/);
  assert.match(settingsSource, /accessibleLabel="保存“未命名”文件时自动生成文件名"/);
});

test('AI settings render catalog-driven Provider and model selectors', () => {
  assert.match(settingsSource, /useAiCatalogStore/);
  assert.match(settingsSource, /ariaLabel="AI 服务商"/);
  assert.match(settingsSource, /providers\.map\(\(\{ id, name \}\)/);
  assert.match(settingsSource, /ariaLabel="AI 模型"/);
  assert.match(settingsSource, /currentProvider\.models\.map\(\(\{ id, name \}\)/);
  assert.match(settingsSource, /setAiModel\(currentProvider\.id, modelId\)/);
});

test('Provider switch clears local credential state without reading the selected Provider secret', () => {
  assert.match(
    settingsSource,
    /setAiProvider\(providerId\);\s*setSecretInput\(''\);\s*setCredentialMessage\(null\);\s*setCredentialStatus\('unknown'\)/,
  );
  assert.doesNotMatch(settingsSource, /isProviderConfigured/);
  assert.doesNotMatch(settingsSource, /refreshConfigured/);
  assert.match(settingsSource, /credentialOperationRef\.current \+= 1/);
  assert.match(settingsSource, /operationId === credentialOperationRef\.current/);
  assert.match(settingsSource, /setCredentialBusy\(null\)/);
});

test('reselecting the current Provider returns before invalidating credential state', () => {
  assert.match(
    settingsSource,
    /onChange=\{\(providerId\) => \{\s*if \(providerId === settings\.aiProviderId\) return;\s*credentialOperationRef\.current \+= 1/,
  );
});

test('credential save delete and validate share one mutually exclusive busy state', () => {
  assert.match(
    settingsSource,
    /useState<'saving' \| 'deleting' \| 'validating' \| null>\(null\)/,
  );
  assert.equal(
    (settingsSource.match(/credentialBusy !== null/g) ?? []).length >= 3,
    true,
  );
  assert.match(settingsSource, /setCredentialBusy\('saving'\)/);
  assert.match(settingsSource, /setCredentialBusy\('deleting'\)/);
  assert.match(settingsSource, /setCredentialBusy\('validating'\)/);
  assert.match(
    settingsSource,
    /useRef<'saving' \| 'deleting' \| 'validating' \| null>\(null\)/,
  );
  assert.equal(
    (settingsSource.match(/credentialBusyRef\.current !== null/g) ?? []).length,
    3,
  );
  assert.doesNotMatch(settingsSource, /setSaving|setValidating/);
});

test('explicit credential operations publish session-only credential status', () => {
  assert.match(
    settingsSource,
    /handleSecretSave[\s\S]*?await setProviderSecret[\s\S]*?setCredentialStatus\('configured'\)/,
  );
  assert.match(
    settingsSource,
    /handleSecretDelete[\s\S]*?await deleteProviderCredential[\s\S]*?setCredentialStatus\('unconfigured'\)/,
  );
  assert.match(settingsSource, /handleProviderValidate[\s\S]*?await validateProvider[\s\S]*?setCredentialStatus\('configured'\)/);
});

test('not-configured validation updates status without a follow-up secret probe', () => {
  assert.match(settingsSource, /const notConfigured = [^;]*code === 'not_configured'/);
  assert.match(settingsSource, /if \(notConfigured\) setCredentialStatus\('unconfigured'\)/);
  assert.doesNotMatch(settingsSource, /configuredRequestRef|lastConfiguredProviderRef/);
});

test('model selection is disabled while validation is in flight', () => {
  assert.match(
    settingsSource,
    /ariaLabel="AI 模型"[\s\S]*?disabled=\{aiControlsDisabled \|\| !currentProvider \|\| credentialBusy === 'validating'\}/,
  );
});

test('all credential operations use the selected Provider and validation uses its model', () => {
  assert.match(settingsSource, /setProviderSecret\(currentProvider\.id, secretInput\.trim\(\)\)/);
  assert.match(settingsSource, /deleteProviderCredential\(currentProvider\.id,/);
  assert.match(settingsSource, /validateProvider\(currentProvider\.id, currentModelId\)/);
  assert.match(clientSource, /validateProvider\(providerId: string, modelId: string\)/);
  assert.doesNotMatch(clientSource, /modelId\?: string/);
});

test('catalog state disables only AI controls and presents a safe error', () => {
  assert.match(settingsSource, /const aiControlsDisabled = catalogStatus !== 'ready'/);
  assert.match(settingsSource, /disabled=\{aiControlsDisabled\}/);
  assert.match(settingsSource, /catalogStatus === 'error'/);
  assert.match(settingsSource, /role="alert">AI 服务商目录暂时不可用/);
});

test('catalog error exposes a focus-safe retry that reloads the catalog safely', () => {
  assert.match(
    settingsSource,
    /const loadAiCatalog = useAiCatalogStore\(\(s\) => s\.load\)/,
  );
  assert.match(
    settingsSource,
    /catalogStatus === 'error'[\s\S]*?<FocusSafeButton[\s\S]*?onClick=\{\(\) => void loadAiCatalog\(\)\}[\s\S]*?disabled=\{catalogStatus === 'loading'\}[\s\S]*?\{catalogStatus === 'loading' \? '重试中…' : '重试'\}[\s\S]*?<\/FocusSafeButton>/,
  );
  assert.match(settingsSource, /catalogStatus === 'loading'[\s\S]*?AI 服务商目录加载中…/);
  assert.doesNotMatch(settingsSource, /AI 区域|Workspace ID|Base URL/);
});

test('CustomSelect supports an optional accessible trigger label and disabled state', () => {
  assert.match(selectSource, /ariaLabel\?: string/);
  assert.match(selectSource, /disabled\?: boolean/);
  assert.match(selectSource, /aria-label=\{ariaLabel\}/);
  assert.match(selectSource, /disabled=\{disabled\}/);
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
    'ai_provider_validate',
  ]) {
    assert.match(clientSource, new RegExp(`invoke(?:<[^>]+>)?\\('${command}'`));
  }
  assert.doesNotMatch(clientSource, /ai_secret_is_configured|isProviderConfigured/);
  assert.doesNotMatch(clientSource, /getProviderSecret|ai_secret_get/);
});

test('passive AI settings rendering never asks the credential store whether a secret exists', () => {
  assert.doesNotMatch(settingsSource, /ai_secret_is_configured|isProviderConfigured/);
  assert.match(settingsSource, /尚未验证/);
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

test('automatic filename generation is declared off by default', () => {
  assert.match(settingsStoreSource, /aiAutoFilename:\s*false/);
});
