import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMarkdownPreview } from '../src/editor/markdownPreview.ts';

test('empty Markdown produces an empty preview tree', () => {
  assert.deepEqual(parseMarkdownPreview('  \n'), []);
});

test('Markdown preview parses headings, inline styles and links', () => {
  const blocks = parseMarkdownPreview('# 标题\n\nHello **bold** *em* `code` ~~del~~ [link](https://example.com).');

  assert.deepEqual(blocks[0], {
    kind: 'heading',
    depth: 1,
    children: [{ kind: 'text', text: '标题' }],
  });
  assert.deepEqual(blocks[1], {
    kind: 'paragraph',
    children: [
      { kind: 'text', text: 'Hello ' },
      { kind: 'strong', children: [{ kind: 'text', text: 'bold' }] },
      { kind: 'text', text: ' ' },
      { kind: 'em', children: [{ kind: 'text', text: 'em' }] },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'code' },
      { kind: 'text', text: ' ' },
      { kind: 'del', children: [{ kind: 'text', text: 'del' }] },
      { kind: 'text', text: ' ' },
      { kind: 'link', href: 'https://example.com', children: [{ kind: 'text', text: 'link' }] },
      { kind: 'text', text: '.' },
    ],
  });
});

test('Markdown preview parses GFM lists, task items and code fences', () => {
  const blocks = parseMarkdownPreview('- [x] done\n- item\n\n1. one\n2. two\n\n```ts\nconst a = 1;\n```');

  assert.deepEqual(blocks[0], {
    kind: 'list',
    ordered: false,
    start: 1,
    items: [
      { task: true, checked: true, blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: 'done' }] }] },
      { task: false, checked: false, blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: 'item' }] }] },
    ],
  });
  assert.equal(blocks[1].kind, 'list');
  assert.equal(blocks[1].kind === 'list' && blocks[1].ordered, true);
  assert.deepEqual(blocks[2], { kind: 'code', lang: 'ts', text: 'const a = 1;' });
});

test('Markdown preview parses blockquotes, tables and horizontal rules', () => {
  const blocks = parseMarkdownPreview('> quote\n\n| A | B |\n| :- | -: |\n| 1 | **2** |\n\n---');

  assert.deepEqual(blocks[0], {
    kind: 'blockquote',
    blocks: [{ kind: 'paragraph', children: [{ kind: 'text', text: 'quote' }] }],
  });
  assert.deepEqual(blocks[1], {
    kind: 'table',
    align: ['left', 'right'],
    header: [[{ kind: 'text', text: 'A' }], [{ kind: 'text', text: 'B' }]],
    rows: [[[{ kind: 'text', text: '1' }], [{ kind: 'strong', children: [{ kind: 'text', text: '2' }] }]]],
  });
  assert.deepEqual(blocks[2], { kind: 'hr' });
});

test('Markdown preview keeps raw HTML as text and blocks unsafe URLs', () => {
  const blocks = parseMarkdownPreview('<script>alert(1)</script>\n\n[x](javascript:alert(1)) ![img](data:text/html,boom) ![ok](https://example.com/a.png)');

  assert.deepEqual(blocks[0], { kind: 'html', text: '<script>alert(1)</script>' });
  const paragraph = blocks[1];
  assert.equal(paragraph.kind, 'paragraph');
  if (paragraph.kind !== 'paragraph') return;
  assert.deepEqual(paragraph.children[0], { kind: 'link', href: null, children: [{ kind: 'text', text: 'x' }] });
  assert.deepEqual(paragraph.children[2], { kind: 'image', src: null, alt: 'img' });
  assert.deepEqual(paragraph.children[4], { kind: 'image', src: 'https://example.com/a.png', alt: 'ok' });
});
