import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectPastedFile, isEditablePasteTarget } from '../src/utils/pasteToFile.ts';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('detects strict JSON objects and arrays', () => {
  assert.deepEqual(detectPastedFile('{"ok":true,"items":[1,2]}'), {
    language: 'json',
    defaultName: 'untitled.json',
  });
  assert.deepEqual(detectPastedFile('[{"id":1},{"id":2}]'), {
    language: 'json',
    defaultName: 'untitled.json',
  });
});

test('detects high-confidence Java source', () => {
  assert.deepEqual(
    detectPastedFile('package demo;\n\npublic class Demo {\n  public static void main(String[] args) {}\n}'),
    { language: 'java', defaultName: 'untitled.java' },
  );
  assert.deepEqual(
    detectPastedFile('public record User(String name, int age) {}'),
    { language: 'java', defaultName: 'untitled.java' },
  );
});

test('detects high-confidence JavaScript source', () => {
  assert.deepEqual(detectPastedFile('export const answer = () => 42;'), {
    language: 'javascript',
    defaultName: 'untitled.js',
  });
  assert.deepEqual(
    detectPastedFile("const fs = require('node:fs');\nmodule.exports = { fs };"),
    { language: 'javascript', defaultName: 'untitled.js' },
  );
});

test('detects structured Markdown', () => {
  assert.deepEqual(detectPastedFile('# Release notes\n\n- Added one\n- Fixed two'), {
    language: 'markdown',
    defaultName: 'untitled.md',
  });
  assert.deepEqual(
    detectPastedFile('## Usage\n\n```js\nconsole.log("ok");\n```'),
    { language: 'markdown', defaultName: 'untitled.md' },
  );
});

test('detects complete cURL commands as Shell source', () => {
  assert.deepEqual(
    detectPastedFile("curl -X POST 'https://api.example.com/users' -H 'Content-Type: application/json' -d '{\"name\":\"Ada\"}'"),
    { language: 'shell', defaultName: 'untitled.sh' },
  );
  assert.deepEqual(
    detectPastedFile(String.raw`$ curl --request PUT \
  --url 'http://localhost:8080/items/1' \
  --header 'Accept: application/json'`),
    { language: 'shell', defaultName: 'untitled.sh' },
  );
  assert.deepEqual(
    detectPastedFile('curl.exe https://example.com/health'),
    { language: 'shell', defaultName: 'untitled.sh' },
  );
});

test('does not treat curl prose or an incomplete executable name as a command', () => {
  for (const text of [
    'curl',
    'curl is a command-line HTTP client.',
    'Run curl https://example.com to test the endpoint.',
    'curling is not a cURL command https://example.com',
  ]) {
    assert.equal(detectPastedFile(text), null, JSON.stringify(text));
  }
});

test('rejects empty, scalar, prose, and ambiguous text', () => {
  for (const text of [
    '',
    '  \n',
    'true',
    '42',
    '"hello"',
    'This is an ordinary sentence.',
    'foo(bar);',
    'className = "button";',
    '- a single list item',
  ]) {
    assert.equal(detectPastedFile(text), null, JSON.stringify(text));
  }
});

test('keeps normal paste behavior for editable targets', () => {
  const editableSelectors = ['input', 'textarea', 'select', '[contenteditable="true"]', '.cm-content'];
  for (const editableSelector of editableSelectors) {
    const target = {
      closest: (selector: string) => selector.includes(editableSelector) ? {} : null,
    } as unknown as EventTarget;
    assert.equal(isEditablePasteTarget(target), true, editableSelector);
  }
});

test('allows paste-to-file handling for non-editable or missing targets', () => {
  const nonEditableTarget = { closest: () => null } as unknown as EventTarget;
  assert.equal(isEditablePasteTarget(nonEditableTarget), false);
  assert.equal(isEditablePasteTarget({} as EventTarget), false);
  assert.equal(isEditablePasteTarget(null), false);
});

test('App opens supported plain-text paste directly as an extensionless untitled tab', () => {
  const pasteHandler = appSource.match(
    /const handlePaste = [\s\S]*?window\.addEventListener\('paste', handlePaste\)/,
  )?.[0] ?? '';

  assert.match(appSource, /detectPastedFile/);
  assert.match(appSource, /isEditablePasteTarget/);
  assert.match(appSource, /window\.addEventListener\('paste',\s*handlePaste\)/);
  assert.match(appSource, /window\.removeEventListener\('paste',\s*handlePaste\)/);
  assert.match(appSource, /event\.clipboardData\?\.getData\('text\/plain'\)/);
  assert.doesNotMatch(pasteHandler, /pickFileToSave/);
  assert.match(
    pasteHandler,
    /addTab\(\{ name: createUntitledName\(\), path: null, content: text, language: detected\.language \}\)/,
  );
  assert.doesNotMatch(pasteHandler, /setPendingPastedFile|setNewFileOpen|prepareDefaultFolder/);
});
