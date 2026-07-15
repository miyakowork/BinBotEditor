import assert from 'node:assert/strict';
import test from 'node:test';
import * as jsonTools from '../src/editor/jsonTools.ts';
import {
  compactJson,
  deepParseJson,
  escapeJsonContent,
  isStrictJsonFile,
  unescapeJsonContent,
} from '../src/editor/jsonTools.ts';

test('strict JSON tools are available only for .json file names', () => {
  assert.equal(isStrictJsonFile('/tmp/settings.json', 'settings.json'), true);
  assert.equal(isStrictJsonFile('/tmp/SETTINGS.JSON', 'SETTINGS.JSON'), true);
  assert.equal(isStrictJsonFile('/tmp/settings.jsonc', 'settings.jsonc'), false);
  assert.equal(isStrictJsonFile(null, 'untitled.json'), false);
});

test('JSON toolbar also supports pathless tabs detected as JSON', () => {
  assert.equal(
    typeof jsonTools.shouldShowJsonTools,
    'function',
    'JSON toolbar visibility helper should exist',
  );

  const shouldShowJsonTools = jsonTools.shouldShowJsonTools as (
    path: string | null,
    name: string,
    language: string | undefined,
  ) => boolean;

  assert.equal(shouldShowJsonTools(null, '未命名20260715211510', 'json'), true);
  assert.equal(shouldShowJsonTools(null, '未命名20260715211510', 'plaintext'), false);
  assert.equal(shouldShowJsonTools('/tmp/settings.json', 'settings.json', 'plaintext'), true);
  assert.equal(shouldShowJsonTools('/tmp/settings.jsonc', 'settings.jsonc', 'json'), false);
});

test('deep parsing recursively expands JSON object and array strings', () => {
  const input = JSON.stringify({
    config: '{"items":"[1,{\\"enabled\\":true}]"}',
    plain: 'hello',
    numeric: '42',
  });

  assert.equal(deepParseJson(input), [
    '{',
    '  "config": {',
    '    "items": [',
    '      1,',
    '      {',
    '        "enabled": true',
    '      }',
    '    ]',
    '  },',
    '  "plain": "hello",',
    '  "numeric": "42"',
    '}',
  ].join('\n'));
});

test('deep parsing rejects an invalid root document without returning partial output', () => {
  assert.throws(() => deepParseJson('{bad json}'), SyntaxError);
});

test('escaping and unescaping the whole document round trips without outer quotes', () => {
  const source = '{\n  "message": "line 1\\nline 2",\n  "path": "C:\\\\tmp"\n}';
  const escaped = escapeJsonContent(source);

  assert.equal(escaped.startsWith('"'), false);
  assert.match(escaped, /\\n/);
  assert.match(escaped, /\\"message\\"/);
  assert.equal(unescapeJsonContent(escaped), source);
});

test('unescaping rejects malformed escaped content', () => {
  assert.throws(() => unescapeJsonContent('bad\\xescape'), SyntaxError);
});

test('compact JSON emits a single-line representation', () => {
  assert.equal(compactJson('{\n  "a": 1,\n  "b": [true, null]\n}'), '{"a":1,"b":[true,null]}');
});
