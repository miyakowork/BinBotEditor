import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const dialogSource = readFileSync(
  new URL('../../src/components/NewFileDialog.tsx', import.meta.url),
  'utf8',
);

test('first-save dialog receives unsaved content and hands configuration to AI settings', () => {
  assert.match(
    appSource,
    /!settingsOpen && pendingNewFileSave && pendingNewFileSaveTab && \(/,
  );
  assert.match(appSource, /sourceContent=\{pendingNewFileSaveTab\.content\}/);
  assert.match(
    appSource,
    /onConfigureAi=\{\(\) => useSettingsStore\.getState\(\)\.openSettings\('ai'\)\}/,
  );
  assert.match(dialogSource, /sourceContent: string/);
  assert.match(dialogSource, /onConfigureAi: \(\) => void/);
});

test('AI naming checks only the catalog before an explicit generation request', () => {
  assert.match(dialogSource, /useAiCatalogStore/);
  assert.doesNotMatch(dialogSource, /isProviderConfigured/);
  assert.match(dialogSource, /type AiAvailability = 'checking' \| 'ready' \| 'unconfigured' \| 'error'/);
  assert.match(dialogSource, /setAiAvailability\('ready'\)/);
  assert.match(dialogSource, /aiAvailability === 'unconfigured'[\s\S]*?配置 AI/);
  assert.match(dialogSource, /aiAvailability === 'checking'[\s\S]*?检查配置…/);
});

test('AI generation visibly locks the filename and prevents creation until it settles', () => {
  assert.match(dialogSource, /generateFilenameSuggestion\(\{[\s\S]*?content: sourceContent/);
  assert.match(dialogSource, /disabled=\{isGenerating\}/);
  assert.match(dialogSource, /aria-busy=\{isGenerating\}/);
  assert.match(dialogSource, /AI 正在分析文件内容并生成名称…/);
  assert.match(dialogSource, /正在生成…/);
  assert.match(dialogSource, /disabled=\{submitting \|\| isGenerating\}/);
  assert.match(dialogSource, /if \(submitting \|\| isGenerating\) return/);
  assert.match(dialogSource, /<form\s+onSubmit=[\s\S]*?event\.preventDefault\(\);\s*void handleSubmit\(\);/);
  assert.match(dialogSource, /disabled=\{submitting \|\| isGenerating\}\s+type="submit"/);
  assert.doesNotMatch(dialogSource, /onKeyDown=|onClick=\{[^}]*handleSubmit/);
});

test('language changes invalidate in-flight AI filename results', () => {
  assert.match(dialogSource, /const invalidateAiGeneration = \(message\?: string\) => \{/);
  assert.match(
    dialogSource,
    /const currentAiRequest = \(\): NewFileFilenameRequestSnapshot => \{[\s\S]*?requestId: aiRequestId\.current/,
  );
  assert.match(
    dialogSource,
    /handleSelectLang[\s\S]*?invalidateAiGeneration\('语言已更改，请重新生成'\)/,
  );
  assert.equal(
    (dialogSource.match(/isNewFileFilenameRequestCurrent\(start, current\)/g) ?? []).length,
    2,
  );
});

test('successful AI names fill directly and expose one visible undo action', () => {
  assert.match(dialogSource, /setAiUndoBaseName\(previousBaseName\)/);
  assert.match(dialogSource, /setBaseName\(splitFileName\(suggestion\)\.base\)/);
  assert.match(dialogSource, /const handleUndoAiName = \(\) => \{/);
  assert.match(dialogSource, /setBaseName\(aiUndoBaseName\)/);
  assert.match(dialogSource, /<Undo2[\s\S]*?撤回/);
});

test('AI failures use the existing safe message mapping and remain retryable', () => {
  assert.match(dialogSource, /aiFilenameErrorMessage\(error\)/);
  assert.match(dialogSource, /if \(notConfigured\) setAiAvailability\('unconfigured'\)/);
  assert.match(dialogSource, /role="alert"[\s\S]*?aiMessage/);
  assert.match(dialogSource, /aiAvailability === 'error'[\s\S]*?重试/);
});
