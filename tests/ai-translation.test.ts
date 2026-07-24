import assert from 'node:assert/strict';
import test from 'node:test';

import {
  TRANSLATION_LANGUAGES,
  translateWithAi,
} from '../src/tools/aiTranslation.ts';

test('builds a bounded AI translation request and parses its structured result', async () => {
  const requests: unknown[] = [];
  const result = await translateWithAi({
    providerId: 'deepseek',
    modelId: 'deepseek-v4-flash',
    text: '你好，世界',
    sourceLanguage: '',
    targetLanguage: 'en',
  }, async (providerId, modelId, request) => {
    requests.push({ providerId, modelId, request });
    return {
      content: JSON.stringify({
        translatedText: 'Hello, world',
        detectedSourceLanguage: 'zh-Hans',
      }),
      providerId,
      modelId,
    };
  });

  assert.equal(result.text, 'Hello, world');
  assert.equal(result.sourceLanguage, 'zh-Hans');
  assert.equal(requests.length, 1);
  const captured = requests[0] as {
    providerId: string;
    modelId: string;
    request: Record<string, unknown>;
  };
  assert.match(
    captured.request.systemPrompt as string,
    /English[\s\S]*translatedText[\s\S]*detectedSourceLanguage/,
  );
  assert.deepEqual(captured, {
    providerId: 'deepseek',
    modelId: 'deepseek-v4-flash',
    request: {
      capability: 'translation',
      systemPrompt: captured.request.systemPrompt,
      userContent: '你好，世界',
      responseFormat: 'json_object',
      maxOutputTokens: 8192,
    },
  });
});

test('rejects empty, oversized, same-language, and malformed translation requests', async () => {
  const neverComplete = async () => {
    throw new Error('AI should not be called');
  };

  await assert.rejects(
    translateWithAi({
      providerId: 'deepseek',
      modelId: 'model',
      text: '   ',
      sourceLanguage: '',
      targetLanguage: 'en',
    }, neverComplete),
    /empty/i,
  );
  await assert.rejects(
    translateWithAi({
      providerId: 'deepseek',
      modelId: 'model',
      text: 'x'.repeat(12_001),
      sourceLanguage: '',
      targetLanguage: 'en',
    }, neverComplete),
    /12,000/,
  );
  await assert.rejects(
    translateWithAi({
      providerId: 'deepseek',
      modelId: 'model',
      text: 'hello',
      sourceLanguage: 'en',
      targetLanguage: 'en',
    }, neverComplete),
    /different/i,
  );
  await assert.rejects(
    translateWithAi({
      providerId: 'deepseek',
      modelId: 'model',
      text: 'hello',
      sourceLanguage: '',
      targetLanguage: 'en',
    }, async () => ({
      content: '{"unexpected":true}',
      providerId: 'deepseek',
      modelId: 'model',
    })),
    /translatedText/,
  );
});

test('language catalog contains stable ids for common translation targets', () => {
  const ids = new Set(TRANSLATION_LANGUAGES.map(({ id }) => id));
  for (const id of ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko', 'fr', 'de', 'es']) {
    assert.equal(ids.has(id), true, `${id} should be available`);
  }
});
