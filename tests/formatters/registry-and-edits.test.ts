import assert from 'node:assert/strict';
import test from 'node:test';
import { FORMATTER_SPECS, isFormatLanguage } from '../../src/formatters/languages.ts';
import { buildFormatEdits } from '../../src/formatters/edits.ts';
import { detectLanguage } from '../../src/utils/languages.ts';

test('registry exposes exactly the approved languages', () => {
  assert.deepEqual(Object.keys(FORMATTER_SPECS).sort(), [
    'css', 'dockerfile', 'html', 'java', 'javascript', 'json', 'kotlin',
    'markdown', 'php', 'python', 'scss', 'shell', 'typescript', 'yaml',
  ]);
  assert.equal(isFormatLanguage('ruby'), false);
  assert.equal(isFormatLanguage('cpp'), false);
  assert.equal(isFormatLanguage('plaintext'), false);
  assert.equal(isFormatLanguage('zsh'), false);
  assert.equal(isFormatLanguage('shell'), true);
});

test('extension detection keeps unsupported lookalikes out of formatter routes', () => {
  assert.equal(detectLanguage('/tmp/theme.scss'), 'scss');
  assert.equal(detectLanguage('/tmp/theme.less'), 'less');
  assert.equal(detectLanguage('/tmp/Makefile'), 'makefile');
  assert.equal(detectLanguage('/tmp/script.fish'), 'fish');
  assert.equal(detectLanguage('/tmp/script.sh'), 'shell');
  assert.equal(detectLanguage('/tmp/script.bash'), 'shell');
  assert.equal(detectLanguage('/tmp/script.zsh'), 'zsh');
});

test('shebang detection separates formatter-supported shells from other dialects', () => {
  assert.equal(detectLanguage('/tmp/script', '#!/bin/bash\n'), 'shell');
  assert.equal(detectLanguage('/tmp/script', '#!/bin/sh\n'), 'shell');
  assert.equal(detectLanguage('/tmp/script', '#!/usr/bin/env sh\n'), 'shell');
  assert.equal(detectLanguage('/tmp/script', '#!/bin/zsh\n'), 'zsh');
  assert.equal(detectLanguage('/tmp/script', '#!/usr/bin/env fish\n'), 'fish');
  assert.equal(detectLanguage('/tmp/script', '#!/bin/csh\n'), 'plaintext');
  assert.equal(detectLanguage('/tmp/script', '#!/usr/bin/env tcsh\n'), 'plaintext');
  assert.equal(detectLanguage('/tmp/script', '#!/bin/ksh\n'), 'plaintext');
  assert.equal(detectLanguage('/tmp/script', '#!/bin/ash\n'), 'plaintext');
  assert.equal(detectLanguage('/tmp/script', '#!/bin/dash\n'), 'plaintext');
});

test('whole-document edits collapse to one replacement and no-op stays empty', () => {
  assert.deepEqual(buildFormatEdits('const x=1', 'const x = 1;\n'), [
    { from: 7, to: 9, insert: ' = 1;\n' },
  ]);
  assert.deepEqual(buildFormatEdits('same\n', 'same\n'), []);
});

test('selection mode includes intersecting complete line hunks only', () => {
  const before = 'const a=1\nconst b=2\nconst c=3\n';
  const after = 'const a = 1;\nconst b = 2;\nconst c = 3;\n';
  assert.deepEqual(buildFormatEdits(before, after, { from: 10, to: 20 }), [
    { from: 10, to: 20, insert: 'const b = 2;\n' },
  ]);
});

test('selection mode excludes a deletion ending exactly at the selection start', () => {
  assert.deepEqual(
    buildFormatEdits('a\nb\nc\n', 'a\nc\n', { from: 4, to: 5 }),
    [],
  );
  assert.deepEqual(
    buildFormatEdits('a\nb\nc\n', 'a\nc\n', { from: 2, to: 3 }),
    [{ from: 2, to: 4, insert: '' }],
  );
});

test('selection mode preserves existing text for insertion-only hunks', () => {
  const before = 'a\nc\n';
  const after = 'a\nb\nc\n';
  const edits = buildFormatEdits(before, after, { from: 2, to: 3 });
  assert.deepEqual(edits, [{ from: 2, to: 2, insert: 'b\n' }]);

  const [edit] = edits;
  const applied = before.slice(0, edit.from) + edit.insert + before.slice(edit.to);
  assert.equal(applied, after);
});

test('selection mode includes an EOF newline for the selected final line', () => {
  assert.deepEqual(
    buildFormatEdits('a', 'a\n', { from: 0, to: 1 }),
    [{ from: 1, to: 1, insert: '\n' }],
  );
  assert.deepEqual(
    buildFormatEdits('a\nb', 'a\nb\n', { from: 2, to: 3 }),
    [{ from: 3, to: 3, insert: '\n' }],
  );
});

test('format ranges reject invalid and non-finite offsets', () => {
  const before = 'abc';
  const after = 'ABC';
  assert.throws(() => buildFormatEdits(before, after, { from: -1, to: 1 }), RangeError);
  assert.throws(() => buildFormatEdits(before, after, { from: 2, to: 1 }), RangeError);
  assert.throws(() => buildFormatEdits(before, after, { from: 0, to: 4 }), RangeError);
  assert.throws(() => buildFormatEdits(before, after, { from: Number.NaN, to: 1 }), RangeError);
  assert.throws(() => buildFormatEdits(before, after, { from: 0, to: Number.NaN }), RangeError);
});
