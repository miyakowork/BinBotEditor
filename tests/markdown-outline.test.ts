import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMarkdownOutline } from '../src/utils/markdownOutline.ts';

test('parses ATX headings with levels, line numbers, and optional closing markers', () => {
  assert.deepEqual(parseMarkdownOutline([
    '# Title',
    'text',
    '  ### Nested heading ###',
    '###### Deep',
    '####### not a heading',
  ].join('\n')), [
    { text: 'Title', level: 1, line: 1 },
    { text: 'Nested heading', level: 3, line: 3 },
    { text: 'Deep', level: 6, line: 4 },
  ]);
});

test('parses Setext headings on the title line', () => {
  assert.deepEqual(parseMarkdownOutline([
    'Primary',
    '=======',
    '',
    'Secondary',
    '---',
  ].join('\n')), [
    { text: 'Primary', level: 1, line: 1 },
    { text: 'Secondary', level: 2, line: 4 },
  ]);
});

test('ignores heading-like text inside backtick and tilde fences', () => {
  assert.deepEqual(parseMarkdownOutline([
    '# Visible',
    '```md',
    '# Hidden',
    'Fake',
    '---',
    '```',
    '~~~',
    '## Also hidden',
    '~~~',
    '## Visible again',
  ].join('\n')), [
    { text: 'Visible', level: 1, line: 1 },
    { text: 'Visible again', level: 2, line: 10 },
  ]);
});

test('ignores empty ATX markers and ordinary horizontal rules', () => {
  assert.deepEqual(parseMarkdownOutline('#\n\n---\ntext'), []);
});
