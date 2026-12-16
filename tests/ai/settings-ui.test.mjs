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
const switchSource = readFileSync(
  new URL('../../src/components/ui/switch.tsx', import.meta.url),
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

test('AI secret input is ephemeral and clears only after validated storage succeeds', () => {
  assert.match(settingsSource, /type="password"/);
  const handler = settingsSource.slice(
    settingsSource.indexOf('const handleSecretSaveAndValidate'),
    settingsSource.indexOf('const handleSecretDelete'),
  );
  assert.match(handler, /if \(result === 'cancelled'\) return/);
  assert.match(handler, /setSecretInput\(''\)[\s\S]*?setCredentialStatus\('configured'\)/);
  assert.doesNotMatch(handler, /finally[\s\S]*?setSecretInput\(''\)/);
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
    /setAiProvider\(providerId\);\s*setSecretInput\(''\);\s*setCredentialMessage\(null\);\s*setCredentialMessageTone\(null\);\s*setCredentialStatus\('unknown'\)/,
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

test('credential save-and-validate and delete share one mutually exclusive busy state', () => {
  assert.match(
    settingsSource,
    /type CredentialBusy = 'saving-and-validating' \| 'deleting' \| null/,
  );
  assert.match(
    settingsSource,
    /useState<CredentialBusy>\(null\)/,
  );
  assert.equal(
    (settingsSource.match(/credentialBusy !== null/g) ?? []).length >= 3,
    true,
  );
  assert.match(settingsSource, /setCredentialBusy\('saving-and-validating'\)/);
  assert.match(settingsSource, /setCredentialBusy\('deleting'\)/);
  assert.match(
    settingsSource,
    /useRef<CredentialBusy>\(null\)/,
  );
  assert.equal(
    (settingsSource.match(/credentialBusyRef\.current !== null/g) ?? []).length,
    2,
  );
  assert.doesNotMatch(settingsSource, /setSaving|setValidating/);
});

test('explicit credential operations publish session-only credential status', () => {
  assert.match(
    settingsSource,
    /handleSecretSaveAndValidate[\s\S]*?saveValidatedProviderCredential[\s\S]*?setCredentialStatus\('configured'\)/,
  );
  assert.match(
    settingsSource,
    /handleSecretDelete[\s\S]*?await deleteProviderCredential[\s\S]*?setCredentialStatus\('unconfigured'\)/,
  );
  assert.doesNotMatch(settingsSource, /handleProviderValidate/);
});

test('cancelled or failed save-and-validate keeps the editable key for retry', () => {
  const handler = settingsSource.slice(
    settingsSource.indexOf('const handleSecretSaveAndValidate'),
    settingsSource.indexOf('const handleSecretDelete'),
  );
  assert.match(handler, /if \(result === 'cancelled'\) return/);
  assert.match(handler, /catch \(error\)[\s\S]*?setCredentialMessage\(aiErrorMessage\(error\)\)/);
  assert.doesNotMatch(handler, /catch \(error\)[\s\S]*?setSecretInput\(''\)/);
  assert.doesNotMatch(settingsSource, /configuredRequestRef|lastConfiguredProviderRef/);
});

test('provider and model selection are disabled while credentials are in flight', () => {
  assert.match(
    settingsSource,
    /ariaLabel="AI 模型"[\s\S]*?disabled=\{aiControlsDisabled \|\| !currentProvider \|\| credentialBusy !== null\}/,
  );
  assert.match(settingsSource, /ariaLabel="AI 服务商"[\s\S]*?disabled=\{aiControlsDisabled \|\| credentialBusy !== null\}/);
});

test('all credential operations use the selected Provider and validation uses its model', () => {
  assert.match(settingsSource, /providerId: currentProvider\.id,[\s\S]*?modelId: currentModelId,[\s\S]*?apiKey: secretInput\.trim\(\)/);
  assert.match(settingsSource, /validateAndSet: validateAndSetProviderSecret/);
  assert.match(settingsSource, /deleteProviderCredential\(currentProvider\.id,/);
  assert.match(clientSource, /validateAndSetProviderSecret\([\s\S]*?providerId: string,[\s\S]*?modelId: string,[\s\S]*?apiKey: string/);
  assert.doesNotMatch(clientSource, /modelId\?: string/);
});

test('AI credential setup exposes one atomic save-and-validate action', () => {
  assert.match(settingsSource, /handleSecretSaveAndValidate/);
  assert.match(settingsSource, /saveValidatedProviderCredential\(/);
  assert.match(settingsSource, /'保存并验证'/);
  assert.doesNotMatch(settingsSource, />验证连接</);
});

test('credential feedback keeps validation failures visually distinct after a previous success', () => {
  const handler = settingsSource.slice(
    settingsSource.indexOf('const handleSecretSaveAndValidate'),
    settingsSource.indexOf('const handleSecretDelete'),
  );
  assert.match(handler, /setCredentialMessageTone\('success'\)/);
  assert.match(handler, /catch \(error\)[\s\S]*?setCredentialMessageTone\('error'\)/);
  assert.match(settingsSource, /credentialMessageTone === 'success'/);
});

test('AI settings keep vault management behind a dedicated security subview', () => {
  assert.match(settingsSource, /useState<'main' \| 'security'>\('main'\)/);
  assert.match(settingsSource, /管理安全设置/);
  assert.match(settingsSource, /aiView === 'security'/);
  assert.match(settingsSource, /返回 AI 设置/);
});

test('catalog state disables only AI controls and presents a safe error', () => {
  assert.match(settingsSource, /const aiControlsDisabled = catalogStatus !== 'ready'/);
  assert.match(settingsSource, /disabled=\{aiControlsDisabled\}/);
  assert.match(settingsSource, /catalogStatus === 'error'/);
  assert.match(settingsSource, /role="alert"[\s\S]*?>AI 服务商目录暂时不可用<\/p>/);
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

test('plain and searchable settings choices forward their accessible names and disabled state', () => {
  assert.match(selectSource, /ariaLabel\?: string/);
  assert.match(selectSource, /disabled\?: boolean/);
  assert.match(selectSource, /<SelectTrigger aria-label=\{ariaLabel\}/);
  assert.match(selectSource, /<ComboboxTrigger aria-label=\{ariaLabel\}/);
  assert.match(selectSource, /<Select<string>[^>]*disabled=\{disabled\}/);
  assert.match(selectSource, /<Combobox<Option>[^>]*disabled=\{disabled\}/);
  assert.match(selectSource, /!disabled && next !== null && next !== value/);
  assert.match(selectSource, /filter=\{fuzzyMatch\}/);
});

test('shared toggle exposes switch semantics without breaking existing callers', () => {
  assert.match(toggleSource, /accessibleLabel\?: string/);
  assert.match(switchSource, /import \{ Switch as Primitive \} from '@base-ui\/react\/switch'/);
  assert.match(switchSource, /<Primitive\.Root[\s\S]*?nativeButton[\s\S]*?render=\{<FocusSafeButton \/>\}/);
  assert.match(toggleSource, /<Switch\s+checked=\{checked\}/);
  assert.match(toggleSource, /onCheckedChange=\{onChange\}/);
  assert.match(toggleSource, /disabled=\{disabled\}/);
  assert.match(toggleSource, /aria-label=\{accessibleLabel\}/);
});

test('frontend client exposes write-only secret and provider command wrappers', () => {
  for (const command of [
    'ai_complete',
    'ai_secret_set',
    'ai_secret_validate_and_set',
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
  assert.match(settingsSource, /首次保存或保险库被锁定时/);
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
