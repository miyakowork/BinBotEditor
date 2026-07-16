import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeneratedFileName,
  clampFilenameMaxChars,
  conflictCandidate,
  normalizeGeneratedBaseName,
  sampleFilenameContent,
} from '../../src/ai/filename.ts';
import {
  generateFilenameSuggestion,
  isManualFilenameRequestCurrent,
  isNewFileFilenameRequestCurrent,
} from '../../src/ai/generateFilename.ts';
import type { AiRequest } from '../../src/ai/types.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

test('samples only the first N Unicode characters', () => {
  assert.equal(sampleFilenameContent('甲乙丙丁tail', 3), '甲乙丙');
});

test('clamps the character setting', () => {
  assert.equal(clampFilenameMaxChars(undefined), 1024);
  assert.equal(clampFilenameMaxChars(1), 128);
  assert.equal(clampFilenameMaxChars(99999), 16384);
});

test('normalizes by language and rejects empty output', () => {
  assert.equal(normalizeGeneratedBaseName('User Service.java', 'java'), 'UserService');
  assert.equal(normalizeGeneratedBaseName('user service', 'python'), 'user_service');
  assert.equal(normalizeGeneratedBaseName('../', 'markdown'), null);
});

test('preserves the current extension and increments conflicts', () => {
  assert.equal(buildGeneratedFileName('user_service.py', 'untitled.py'), 'user_service.py');
  assert.equal(conflictCandidate('user_service.py', 2), 'user_service-2.py');
});

test('reserves basename space for the conflict suffix', () => {
  const base = 'a'.repeat(80);
  assert.equal(conflictCandidate(`${base}.ts`, 2), `${'a'.repeat(78)}-2.ts`);
});

test('filename generation forwards the selected provider and model', async () => {
  const requests: Array<{ providerId: string; modelId: string; request: AiRequest }> = [];
  const content = `${'x'.repeat(17000)}PRIVATE_TAIL`;
  const filename = await generateFilenameSuggestion({
    providerId: 'configured-provider',
    modelId: 'configured-model',
    language: 'typescript',
    currentName: 'untitled.ts',
    content,
    maxChars: 99999,
  }, async (providerId, modelId, request) => {
    requests.push({ providerId, modelId, request });
    return { content: '{"filename":"user service.ts"}', providerId, modelId: 'configured-model' };
  });

  assert.equal(filename, 'user-service.ts');
  assert.equal(requests[0].providerId, 'configured-provider');
  assert.equal(requests[0].modelId, 'configured-model');
  assert.equal(Array.from(requests[0].request.userContent).length, 16384);
  assert.doesNotMatch(requests[0].request.userContent, /PRIVATE_TAIL/);
  assert.match(requests[0].request.systemPrompt, /typescript/);
  assert.match(requests[0].request.systemPrompt, /\.ts/);
  assert.match(requests[0].request.systemPrompt, /\{\s*"filename"\s*:\s*"\.\.\."\s*\}/);
  assert.equal(requests[0].request.responseFormat, 'json_object');
});

test('filename generation rejects blank samples before invoking the provider', async () => {
  let called = false;
  await assert.rejects(
    generateFilenameSuggestion({
      providerId: 'configured-provider',
      modelId: 'configured-model',
      language: 'python',
      currentName: 'untitled.py',
      content: '   \n',
      maxChars: 1,
    }, async () => {
      called = true;
      throw new Error('must not be called');
    }),
    /empty/i,
  );
  assert.equal(called, false);
});

test('filename generation parses only the filename property', async () => {
  await assert.rejects(
    generateFilenameSuggestion({
      providerId: 'configured-provider',
      modelId: 'configured-model',
      language: 'typescript',
      currentName: 'untitled.ts',
      content: 'const value = 1;',
      maxChars: 1024,
    }, async (providerId, modelId) => ({
      content: '{"name":"wrong.ts"}',
      providerId,
      modelId,
    })),
    /filename/i,
  );
});

test('manual filename request becomes stale when provider/model switches before completion', async () => {
  const completion = deferred<string>();
  const start = {
    requestId: 1,
    tabId: 'tab-1',
    path: '/work/file.ts',
    providerId: 'deepseek',
    modelId: 'deepseek-v4-pro',
  };
  let current = { ...start };
  const pending = completion.promise.then(() => isManualFilenameRequestCurrent(start, current));

  current = { ...current, providerId: 'qwen', modelId: 'qwen3.7-plus' };
  completion.resolve('stale-name.ts');

  assert.equal(await pending, false);
});

test('new-file filename results require the same request, language, provider, and model', () => {
  const start = {
    requestId: 4,
    language: 'typescript',
    providerId: 'deepseek',
    modelId: 'deepseek-chat',
  };

  assert.equal(isNewFileFilenameRequestCurrent(start, start), true);
  assert.equal(isNewFileFilenameRequestCurrent(start, { ...start, requestId: 5 }), false);
  assert.equal(isNewFileFilenameRequestCurrent(start, { ...start, language: 'python' }), false);
  assert.equal(isNewFileFilenameRequestCurrent(start, { ...start, providerId: 'qwen' }), false);
  assert.equal(isNewFileFilenameRequestCurrent(start, { ...start, modelId: 'qwen-plus' }), false);
});
