import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(new URL('../../src/components/Editor.tsx', import.meta.url), 'utf8');
const dialogSource = readFileSync(new URL('../../src/components/RenamePathDialog.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../../src/store/editorStore.ts', import.meta.url), 'utf8');
const clientSource = readFileSync(new URL('../../src/ai/client.ts', import.meta.url), 'utf8');
const providersSource = readFileSync(new URL('../../src/ai/providers.ts', import.meta.url), 'utf8');

test('editor menu exposes AI filename generation near Format and disables it while loading', () => {
  assert.match(editorSource, /label: '格式化'[\s\S]*?label: 'AI 生成文件名'/);
  assert.match(editorSource, /label: 'AI 生成文件名'[\s\S]*?disabled: catalogStatus !== 'ready' \|\| isGeneratingFilename/);
});

test('manual generation requires a ready catalog and forwards the reconciled provider/model', () => {
  const generationHandler = editorSource.slice(
    editorSource.indexOf('const handleGenerateFilename'),
    editorSource.indexOf('const handleRefreshFolderTree'),
  );
  assert.match(generationHandler, /catalogStatus !== 'ready'/);
  assert.match(generationHandler, /providerId: settings\.aiProviderId[\s\S]*?modelId: settings\.aiModelByProvider\[settings\.aiProviderId\]/);
  assert.match(generationHandler, /generateFilenameSuggestion\(\{[\s\S]*?providerId: start\.providerId,[\s\S]*?modelId: start\.modelId/);
});

test('manual success and error discard deferred results after provider/model switch', () => {
  const generationHandler = editorSource.slice(
    editorSource.indexOf('const handleGenerateFilename'),
    editorSource.indexOf('const handleRefreshFolderTree'),
  );
  assert.match(generationHandler, /providerId: currentSettings\.aiProviderId[\s\S]*?modelId: currentSettings\.aiModelByProvider\[currentSettings\.aiProviderId\]/);
  assert.equal((generationHandler.match(/isManualFilenameRequestCurrent\(start, current\)/g) ?? []).length, 2);
});

test('editor passes the generated suggestion to RenamePathDialog', () => {
  assert.match(dialogSource, /suggestion\?: string/);
  assert.match(editorSource, /<RenamePathDialog[\s\S]*?suggestion=\{/);
});

test('unsaved rename changes only path-null tabs and persists the session', () => {
  assert.match(storeSource, /renameUnsavedTab: \(id, name\) => \{[\s\S]*?tab\.path === null[\s\S]*?saveSession\(get\(\)\)/);
});

test('manual flow handles unsaved and disk files through their respective rename paths', () => {
  assert.match(editorSource, /renameUnsavedTab\(/);
  assert.match(editorSource, /await pathMutationCoordinator\.rename\([\s\S]*?renameDestinationPath\(pending\.path, newName\)[\s\S]*?renamePath\(currentPath[\s\S]*?renameOpenPaths\([\s\S]*?refreshFolderTree/);
});

test('provider-specific URL and model details stay out of filename prompt code', () => {
  const generatorSource = readFileSync(new URL('../../src/ai/generateFilename.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(generatorSource, /api\.deepseek|deepseek-chat|deepseek-reasoner/i);
});

test('generation failures are shown through a persistent safe status instead of console only', () => {
  assert.match(editorSource, /setFilenameNotice\(\{[\s\S]*?tone: 'error',[\s\S]*?message: aiFilenameErrorMessage\(error\)/);
  assert.match(editorSource, /role="status"[\s\S]*?filenameNotice\.message/);
});

test('not configured error exposes an accessible action that opens AI settings', () => {
  assert.match(editorSource, /前往 AI 设置/);
  assert.match(editorSource, /openSettings\('ai'\)/);
  assert.match(editorSource, /aria-label=\{filenameNotice\.actionLabel\}/);
});

test('stale generation failures cannot show a notice on a changed tab or path', () => {
  const generationHandler = editorSource.slice(
    editorSource.indexOf('const handleGenerateFilename'),
    editorSource.indexOf('const handleRefreshFolderTree'),
  );
  assert.match(
    generationHandler,
    /catch \(error\) \{[\s\S]*?const current: ManualFilenameRequestSnapshot[\s\S]*?isManualFilenameRequestCurrent\(start, current\)[\s\S]*?setFilenameNotice\(\{[\s\S]*?tone: 'error'/,
  );
});

test('a post-rename tree refresh failure is reported as partial success with a safe retry', () => {
  assert.match(editorSource, /renameOpenPaths\([\s\S]*?setPendingFilenameRename\(null\)[\s\S]*?try \{[\s\S]*?refreshFolderTree[\s\S]*?catch[\s\S]*?已重命名，文件树刷新失败/);
  assert.match(editorSource, /已重命名，文件树刷新失败[\s\S]*?重新刷新文件树/);
  assert.match(editorSource, /onClick=\{\(\) => void handleRefreshFolderTree\(\)\}/);
});

test('public frontend command response types expose no secret field', () => {
  const typesSource = readFileSync(new URL('../../src/ai/types.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(typesSource, /(?:apiKey|api_key)\s*[?:]/);
  assert.doesNotMatch(clientSource, /ai_secret_get|getProviderSecret/);
});

test('AI completion requires explicit provider and model without a local fallback', () => {
  assert.doesNotMatch(clientSource, /@deprecated|modelIdOrRequest|BOOTSTRAP_AI_MODEL_BY_PROVIDER/);
  assert.match(clientSource, /completeAi\([\s\S]*?providerId: string,[\s\S]*?modelId: string,[\s\S]*?request: AiRequest/);
  assert.doesNotMatch(providersSource, /DEEPSEEK_PROVIDER_ID|Kept temporarily|compatib/i);
});
