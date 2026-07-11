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
});

test('extension detection keeps unsupported lookalikes out of formatter routes', () => {
  assert.equal(detectLanguage('/tmp/theme.scss'), 'scss');
  assert.equal(detectLanguage('/tmp/theme.less'), 'less');
  assert.equal(detectLanguage('/tmp/Makefile'), 'makefile');
  assert.equal(detectLanguage('/tmp/script.fish'), 'fish');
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
