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

test('App routes supported plain-text paste through the shared new-file dialog', () => {
  const pasteHandler = appSource.match(
    /const handlePaste = async[\s\S]*?window\.addEventListener\('paste', handlePaste\)/,
  )?.[0] ?? '';

  assert.match(appSource, /detectPastedFile/);
  assert.match(appSource, /isEditablePasteTarget/);
  assert.match(appSource, /window\.addEventListener\('paste',\s*handlePaste\)/);
  assert.match(appSource, /window\.removeEventListener\('paste',\s*handlePaste\)/);
  assert.match(appSource, /event\.clipboardData\?\.getData\('text\/plain'\)/);
  assert.doesNotMatch(pasteHandler, /pickFileToSave/);
  assert.match(
    pasteHandler,
    /setPendingPastedFile\(\{ content: text, language: detected\.language \}\)/,
  );
  assert.match(pasteHandler, /setNewFileOpen\(true\)/);
  assert.match(appSource, /initialBaseName="untitled"/);
  assert.match(appSource, /initialLanguage=\{pendingPastedFile\?\.language \?\? 'markdown'\}/);
});

test('App consumes or clears pending pasted content across dialog outcomes', () => {
  assert.match(appSource, /const content = pendingPastedFile\?\.content \?\? ''/);
  assert.match(appSource, /createFile\(currentPath, content\)/);
  assert.match(appSource, /addTab\(\{ name, path: null, content, language \}\)/);
  assert.match(
    appSource,
    /const handleNewFileCancel = \(\) => \{[\s\S]*?setPendingPastedFile\(null\)/,
  );
  assert.match(
    appSource,
    /const handleNewFile = async \(\) => \{[\s\S]*?setPendingPastedFile\(null\)/,
  );
});
