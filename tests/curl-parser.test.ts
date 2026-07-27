import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCurlCommand, tokenizeCurlCommand } from '../src/tools/curlParser.ts';

test('tokenizes quotes, escapes, and backslash-continued lines', () => {
  const result = tokenizeCurlCommand(`curl "https://example.test/a b" \\
    -H 'X-Name: Bin Bot' \\
    --data-raw "{\\"ok\\":true}"`);
  assert.deepEqual(result, {
    ok: true,
    value: [
      'curl',
      'https://example.test/a b',
      '-H',
      'X-Name: Bin Bot',
      '--data-raw',
      '{"ok":true}',
    ],
  });
});

test('rejects unterminated quotes and trailing escapes', () => {
  for (const input of ["curl 'https://example.test", 'curl https://example.test\\']) {
    const result = tokenizeCurlCommand(input);
    assert.equal(result.ok, false, input);
  }
});

test('parses method, URL, repeated query values, headers, and JSON body', () => {
  const result = parseCurlCommand(
    "curl 'https://example.test/api?q=one&q=two' -X PATCH "
      + "-H 'Authorization: Bearer secret' -H 'Content-Type: application/json' "
      + "--data-raw '{\"name\":\"BinBot\"}'",
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.method, 'PATCH');
  assert.equal(result.value.url, 'https://example.test/api?q=one&q=two');
  assert.deepEqual(result.value.query, [
    { name: 'q', value: 'one' },
    { name: 'q', value: 'two' },
  ]);
  assert.deepEqual(result.value.headers, [
    { name: 'Authorization', value: 'Bearer secret' },
    { name: 'Content-Type', value: 'application/json' },
  ]);
  assert.equal(result.value.body, '{"name":"BinBot"}');
  assert.deepEqual(result.value.warnings, []);
});

test('supports --url and equals forms while inferring POST from data', () => {
  const result = parseCurlCommand(
    "curl --url=https://example.test/items --header='Accept: application/json' "
      + "--data=first=one --data-binary=second=two",
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.method, 'POST');
  assert.equal(result.value.url, 'https://example.test/items');
  assert.equal(result.value.body, 'first=one&second=two');
});

test('defaults to GET, imports common request switches, and reports unsupported options without blocking a valid request', () => {
  const result = parseCurlCommand('curl --compressed -L https://example.test/health');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.method, 'GET');
  assert.equal(result.value.body, null);
  assert.equal(result.value.followRedirects, true);
  assert.deepEqual(result.value.warnings, ['暂未解析选项：--compressed']);
});

test('imports cURL header shortcuts and skips unsupported form arguments without treating them as a URL', () => {
  const result = parseCurlCommand(
    "curl -A 'BinBot Client' -b 'session=abc' -e 'https://editor.test' -F 'file=@sample.txt' https://example.test/upload",
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value.headers, [
    { name: 'User-Agent', value: 'BinBot Client' },
    { name: 'Cookie', value: 'session=abc' },
    { name: 'Referer', value: 'https://editor.test' },
  ]);
  assert.deepEqual(result.value.warnings, ['暂未解析选项：-F']);
});

test('accepts a curl executable path and preserves URL decoding', () => {
  const result = parseCurlCommand("/usr/bin/curl 'https://example.test/?name=Bin%20Bot&empty='");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value.query, [
    { name: 'name', value: 'Bin Bot' },
    { name: 'empty', value: '' },
  ]);
});

test('rejects non-curl commands, missing option values, invalid headers, and missing URLs', () => {
  for (const input of [
    'wget https://example.test',
    'curl -X',
    'curl -H',
    "curl -H 'not-a-header' https://example.test",
    "curl --data 'a=1'",
    'curl https://example.test https://second.test',
  ]) {
    const result = parseCurlCommand(input);
    assert.equal(result.ok, false, input);
  }
});
