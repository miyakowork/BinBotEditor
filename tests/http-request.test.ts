import assert from 'node:assert/strict';
import test from 'node:test';

import { parseCurlCommand } from '../src/tools/curlParser.ts';
import {
  buildHttpRequestPayload,
  createHttpDraftFromCurl,
  hasHttpDraftContent,
} from '../src/tools/httpRequest.ts';
import { createHttpRequestState } from '../src/tools/toolTabs.ts';

test('builds an HTTP request from enabled fields and supplies a JSON content type', () => {
  const state = createHttpRequestState();
  state.draft = {
    ...state.draft,
    method: 'post',
    url: 'https://example.test/items?existing=yes',
    query: [
      { id: 'page', name: 'page', value: '2', enabled: true },
      { id: 'ignored', name: 'ignored', value: 'no', enabled: false },
    ],
    headers: [{ id: 'accept', name: 'Accept', value: 'application/json', enabled: true }],
    bodyKind: 'json',
    body: '{"name":"BinBot"}',
  };

  const result = buildHttpRequestPayload(state.draft);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.method, 'POST');
  assert.equal(result.value.url, 'https://example.test/items?existing=yes&page=2');
  assert.deepEqual(result.value.headers, [
    { name: 'Accept', value: 'application/json' },
    { name: 'Content-Type', value: 'application/json' },
  ]);
  assert.equal(result.value.body, '{"name":"BinBot"}');
});

test('rejects invalid and non-network request URLs before invoking the backend', () => {
  const state = createHttpRequestState();
  for (const url of ['', 'example.test/no-scheme', 'file:///private/secret']) {
    const result = buildHttpRequestPayload({ ...state.draft, url });
    assert.equal(result.ok, false, url);
  }
});

test('imports ordinary browser cURL into an editable request draft without preserving the command', () => {
  const parsed = parseCurlCommand(
    "curl.exe 'https://example.test/v1/users?role=admin' -X PATCH "
      + "-H 'Authorization: Bearer session-secret' -H 'Content-Type: application/json' "
      + "--data-raw '{\"active\":true}'",
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  const draft = createHttpDraftFromCurl(parsed.value);
  assert.equal(draft.method, 'PATCH');
  assert.equal(draft.url, 'https://example.test/v1/users');
  assert.deepEqual(draft.query.map(({ name, value }) => ({ name, value })), [{ name: 'role', value: 'admin' }]);
  assert.deepEqual(draft.headers.map(({ name, value }) => ({ name, value })), [
    { name: 'Authorization', value: 'Bearer session-secret' },
    { name: 'Content-Type', value: 'application/json' },
  ]);
  assert.equal(draft.bodyKind, 'json');
  assert.equal(draft.body, '{"active":true}');
  assert.equal(hasHttpDraftContent(draft), true);
});
