import assert from 'node:assert/strict';
import test from 'node:test';
import * as jsonTools from '../src/editor/jsonTools.ts';
import {
  compactJson,
  deepParseJson,
  escapeJsonContent,
  formatJson,
  isStrictJsonFile,
  unescapeJsonContent,
} from '../src/editor/jsonTools.ts';

test('strict JSON tools are available only for .json file names', () => {
  assert.equal(isStrictJsonFile('/tmp/settings.json', 'settings.json'), true);
  assert.equal(isStrictJsonFile('/tmp/SETTINGS.JSON', 'SETTINGS.JSON'), true);
  assert.equal(isStrictJsonFile('/tmp/settings.jsonc', 'settings.jsonc'), true);
  assert.equal(isStrictJsonFile('/tmp/settings.json5', 'settings.json5'), false);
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
  assert.equal(shouldShowJsonTools('/tmp/settings.jsonc', 'settings.jsonc', 'json'), true);
  assert.equal(shouldShowJsonTools('/tmp/settings.json5', 'settings.json5', 'json'), false);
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

test('JSON transformations preserve raw numbers, duplicate keys, key order and escape sequences', () => {
  const raw = String.raw`{"id":9007199254740993,"id":-123456789012345678901234567890,"2":-0,"1":1.2300e+400,"x":[0.00000000000000000001234,1E-999],"escaped":"\u0041\/B"}`;
  assert.equal(compactJson(raw), raw);
  assert.equal(compactJson(deepParseJson(raw)), raw);
  assert.equal(deepParseJson('9007199254740993'), '9007199254740993');
  assert.equal(compactJson('  -0.000e+002  '), '-0.000e+002');
});

test('deep parsing expands only valid object and array values, including nested large IDs', () => {
  const nested = '{"id":9007199254740993,"id":1.0000000000000001}';
  const encoded = JSON.stringify([nested]);
  const input = JSON.stringify({
    '[1]': encoded,
    invalid: '{"id":}',
    text: '9007199254740993',
    before: '[1,]',
  });
  const expected = input.replace(JSON.stringify(encoded), '[' + nested + ']');
  assert.equal(compactJson(deepParseJson(input)), expected);
  assert.equal(compactJson(input), input);
  assert.equal(compactJson(deepParseJson(JSON.stringify(nested))), nested);
});

test('deep parsing preserves JSONC comments and trailing commas, compact copy produces strict JSON', () => {
  const input = [
    '{ // header',
    '  "url": "https://example.org/a /* b */ ,] // c",',
    '  "id": 9007199254740993, /* keep */',
    '  "id": "[123456789012345678901234567890]",',
    '  "a": [true, // tail',
    '  ],',
    '}',
  ].join('\n');
  const deep = deepParseJson(input);
  assert.match(deep, /\/\/ header/);
  assert.match(deep, /\/\* keep \*\//);
  assert.match(deep, /true, \/\/ tail\s*\],\s*}/);
  const expected = '{"url":"https://example.org/a /* b */ ,] // c","id":9007199254740993,"id":[123456789012345678901234567890],"a":[true]}';
  assert.equal(compactJson(deep), expected);
  assert.equal(compactJson(input), expected.replace('[123456789012345678901234567890]', '"[123456789012345678901234567890]"'));
});

test('neither JSON action returns partial content for a malformed document', () => {
  for (const input of ['', '// comment', '{bad}', '{"x":1 "x":2}', '[1,,2]', '[1e+]', '{"x":01}', '"\\x"', '1 2', '{} /*']) {
    assert.throws(() => deepParseJson(input), SyntaxError, input);
    assert.throws(() => compactJson(input), SyntaxError, input);
  }
});

test('formatJson pretty prints with the configured indentation and trailing newline', () => {
  assert.deepEqual(
    formatJson('{"a":1,"b":[true,null]}'),
    { text: '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ]\n}\n', issues: [] },
  );
  assert.deepEqual(
    formatJson('{"a":{"b":1}}', 4),
    { text: '{\n    "a": {\n        "b": 1\n    }\n}\n', issues: [] },
  );
  assert.deepEqual(formatJson('  \n'), { text: '  \n', issues: [] });
});

test('formatJson preserves comments, trailing commas, duplicate keys and big integers', () => {
  const source = [
    '{',
    '// top comment',
    '"a":1, /* inline */',
    '"dup":1,"dup":2,',
    '"big":123456789012345678901234567890,',
    '"nested":{"x":[1,2,{"y":"s"}],},',
    '}',
  ].join('\n');
  const { text: formatted, issues } = formatJson(source);

  assert.deepEqual(issues, []);
  assert.match(formatted, /\/\/ top comment/);
  assert.match(formatted, /"a": 1, \/\* inline \*\//);
  assert.match(formatted, /"dup": 1,\n  "dup": 2,/);
  assert.match(formatted, /"big": 123456789012345678901234567890,/);
  assert.match(formatted, /"nested": \{\n    "x": \[\n      1,\n      2,\n      \{\n        "y": "s"\n      \}\n    \],\n  \},/);
  assert.ok(formatted.endsWith('}\n'));
});

test('formatJson formats partially invalid JSON and reports issue positions', () => {
  const missingComma = formatJson('{"a":1 "b":2}');

  assert.equal(missingComma.text, '{\n  "a": 1 "b": 2\n}\n');
  assert.deepEqual(missingComma.issues, [{
    offset: 11,
    length: 3,
    line: 2,
    column: 10,
    message: '此处缺少逗号 ","',
  }]);

  const unclosed = formatJson('{"a":1,\n// c\n"b":[1,2,}');
  assert.equal(unclosed.text, '{\n  "a": 1,\n  // c\n  "b": [\n    1,\n    2,\n  }\n');
  assert.equal(unclosed.issues.length, 3);
  assert.equal(unclosed.issues[0].message, '此处缺少值');
  assert.equal(unclosed.issues[0].line, 7);
  assert.equal(unclosed.issues[1].message, '此处缺少右方括号 "]"');
  assert.equal(unclosed.issues[2].message, '此处缺少右花括号 "}"');

  const invalidToken = formatJson('{bad}');
  assert.equal(invalidToken.issues[0].message, '无效符号');
  assert.match(invalidToken.text, /bad/);
});
