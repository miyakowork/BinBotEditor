import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSource, type FormatterBackends } from '../../src/formatters/service.ts';

test('embedded formatter receives the selection range and returns filtered edits', async () => {
  const requests: unknown[] = [];
  const backends: FormatterBackends = {
    formatEmbedded: async (request) => {
      requests.push(request);
      return 'a\nB\nc\n';
    },
    formatKotlin: async () => assert.fail('Kotlin backend must not run'),
  };

  const result = await formatSource({
    language: 'javascript',
    text: 'a\nb\nc\n',
    range: { from: 2, to: 3 },
  }, backends);

  assert.deepEqual(requests, [{
    language: 'javascript',
    text: 'a\nb\nc\n',
    range: { from: 2, to: 3 },
  }]);
  assert.deepEqual(result.edits, [{ from: 2, to: 4, insert: 'B\n' }]);
});

test('Kotlin uses the fixed Kotlin backend and creates document edits', async () => {
  const inputs: string[] = [];
  const backends: FormatterBackends = {
    formatEmbedded: async () => assert.fail('Worker backend must not run'),
    formatKotlin: async (text) => {
      inputs.push(text);
      return 'HELLO';
    },
  };
  const result = await formatSource({ language: 'kotlin', text: 'hello' }, backends);
  assert.deepEqual(inputs, ['hello']);
  assert.deepEqual(result.edits, [{ from: 0, to: 5, insert: 'HELLO' }]);
});

test('no-op output returns no edits', async () => {
  const backends: FormatterBackends = {
    formatEmbedded: async (request) => request.text,
    formatKotlin: async (text) => text,
  };
  assert.deepEqual(
    await formatSource({ language: 'python', text: 'x = 1\n' }, backends),
    { edits: [] },
  );
});

test('unsupported languages fail before a backend runs', async () => {
  let called = false;
  const backends: FormatterBackends = {
    formatEmbedded: async () => { called = true; return ''; },
    formatKotlin: async () => { called = true; return ''; },
  };
  await assert.rejects(
    formatSource({ language: 'text', text: 'plain' }, backends),
    (error: unknown) => error instanceof Error
      && 'code' in error
      && error.code === 'unsupported',
  );
  assert.equal(called, false);
});
