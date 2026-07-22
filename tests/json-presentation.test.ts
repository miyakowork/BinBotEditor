import assert from 'node:assert/strict';
import test from 'node:test';

import { prepareJsonPresentation } from '../src/tools/jsonPresentation.ts';

test('formats valid JSON and classifies tokens for syntax highlighting', () => {
  const result = prepareJsonPresentation('{"name":"BinBot","count":2,"active":true,"empty":null}');

  assert.equal(result.isJson, true);
  assert.equal(
    result.display,
    '{\n  "name": "BinBot",\n  "count": 2,\n  "active": true,\n  "empty": null\n}',
  );
  assert.ok(result.tokens.some((token) => token.kind === 'key' && token.value === '"name"'));
  assert.ok(result.tokens.some((token) => token.kind === 'string' && token.value === '"BinBot"'));
  assert.ok(result.tokens.some((token) => token.kind === 'number' && token.value === '2'));
  assert.ok(result.tokens.some((token) => token.kind === 'boolean' && token.value === 'true'));
  assert.ok(result.tokens.some((token) => token.kind === 'null' && token.value === 'null'));
});

test('preserves non-JSON request bodies as plain text', () => {
  const result = prepareJsonPresentation('name=BinBot&active=true');

  assert.equal(result.isJson, false);
  assert.equal(result.display, 'name=BinBot&active=true');
  assert.deepEqual(result.tokens, [{ kind: 'plain', value: 'name=BinBot&active=true' }]);
});
