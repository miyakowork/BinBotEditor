import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(new URL('../../src/components/Editor.tsx', import.meta.url), 'utf8');
const dialogSource = readFileSync(new URL('../../src/components/RenamePathDialog.tsx', import.meta.url), 'utf8');
const storeSource = readFileSync(new URL('../../src/store/editorStore.ts', import.meta.url), 'utf8');

test('editor menu exposes AI filename generation near Format and disables it while loading', () => {
  assert.match(editorSource, /label: '格式化'[\s\S]*?label: 'AI 生成文件名'/);
  assert.match(editorSource, /label: 'AI 生成文件名'[\s\S]*?disabled: isGeneratingFilename/);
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
  assert.match(editorSource, /await renamePath\([\s\S]*?renameOpenPaths\([\s\S]*?refreshFolderTree/);
});

test('provider-specific URL and model details stay out of filename prompt code', () => {
  const generatorSource = readFileSync(new URL('../../src/ai/generateFilename.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(generatorSource, /api\.deepseek|deepseek-chat|deepseek-reasoner/i);
});
