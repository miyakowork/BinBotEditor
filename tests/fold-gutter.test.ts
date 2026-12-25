import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState, type Extension } from '@codemirror/state';
import { ensureSyntaxTree, foldable, foldEffect, unfoldEffect } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { editorFoldGutter, foldTarget } from '../src/editor/foldGutter.ts';

function editor(doc: string, language: Extension = javascript()) {
  const state = EditorState.create({ doc, extensions: [language, editorFoldGutter()] });
  // Headless tests have no EditorView to finish a time-sliced parse in the background.
  ensureSyntaxTree(state, state.doc.length, 500);
  return state.update({}).state;
}

function arrow(state: EditorState, number: number) {
  const line = state.doc.line(number);
  const fold = foldable(state, line.from, line.to);
  assert.ok(fold, 'expected a fold arrow on line ' + number);
  return { ...fold, folded: false };
}

const nested = `function run() {

  if (ready) {
    start()
  }
  return true
}
done()`;

test('the opening arrow, blank lines, body and closing brace target the same fold', () => {
  const state = editor(nested);
  for (const n of [1, 2, 6, 7]) {
    assert.deepEqual(foldTarget(state, state.doc.line(n)), arrow(state, 1));
  }
  assert.equal(foldTarget(state, state.doc.line(8)), null);
});

test('nested lines target the innermost fold and shared boundaries prefer a visible arrow', () => {
  const state = editor(nested.replace('  }', '  } else {\n    stop()\n  }'));
  for (const n of [3, 4]) assert.deepEqual(foldTarget(state, state.doc.line(n)), arrow(state, 3));
  for (const n of [5, 6, 7]) assert.deepEqual(foldTarget(state, state.doc.line(n)), arrow(state, 5));
});

test('a collapsed row expands its visible fold and retains any folded children', () => {
  let state = editor(nested);
  const child = arrow(state, 3);
  const parent = arrow(state, 1);
  state = state.update({ effects: foldEffect.of(child) }).state;
  const childRow = { from: state.doc.line(3).from, to: state.doc.line(5).to };
  assert.deepEqual(foldTarget(state, childRow), { ...child, folded: true });
  assert.deepEqual(foldTarget(state, state.doc.line(6)), parent);
  state = state.update({ effects: foldEffect.of(parent) }).state;
  const parentRow = { from: 0, to: state.doc.line(7).to };
  assert.deepEqual(foldTarget(state, parentRow), { ...parent, folded: true });
  state = state.update({ effects: unfoldEffect.of(parent) }).state;
  assert.deepEqual(foldTarget(state, childRow), { ...child, folded: true });
  assert.equal(state.doc.toString(), nested);
});

test('JSON arrays and indentation-based Python blocks follow their language providers', () => {
  const data = editor('{\n  "values": [\n    1\n  ]\n}', json());
  assert.deepEqual(foldTarget(data, data.doc.line(3)), arrow(data, 2));
  assert.deepEqual(foldTarget(data, data.doc.line(5)), arrow(data, 1));
  const py = editor('def run():\n    if ready:\n        start()\n    return True\ndone()', python());
  assert.deepEqual(foldTarget(py, py.doc.line(3)), arrow(py, 2));
  assert.deepEqual(foldTarget(py, py.doc.line(4)), arrow(py, 1));
  assert.equal(foldTarget(py, py.doc.line(5)), null);
});

test('Markdown heading folds cover sibling blocks and stop before the next section', () => {
  const state = editor('# Title\n\nIntro\n\n## Child\n\nBody\n\n# End', markdown());
  assert.deepEqual(foldTarget(state, state.doc.line(3)), arrow(state, 1));
  assert.deepEqual(foldTarget(state, state.doc.line(7)), arrow(state, 5));
  assert.equal(foldTarget(state, state.doc.line(8)), null);
  assert.equal(foldTarget(state, state.doc.line(9)), null);
});

test('Setext sections respect fenced blocks and refresh when the document changes', () => {
  const state = editor('Title\n=====\n\nIntro\n\n~~~\ncode\n~~~\n\nEnd', markdown());
  assert.deepEqual(foldTarget(state, state.doc.line(4)), arrow(state, 1));
  assert.deepEqual(foldTarget(state, state.doc.line(7)), arrow(state, 6));
  assert.deepEqual(foldTarget(state, state.doc.line(10)), arrow(state, 1));
  const next = state.update({ changes: { from: 0, to: state.doc.line(3).from } }).state;
  assert.equal(foldTarget(next, next.doc.line(next.doc.lines)), null);
});

test('plain text and single-line objects have no clickable band', () => {
  for (const state of [editor(nested, []), editor('const value = { ok: true }')]) {
    assert.equal(foldTarget(state, state.doc.line(1)), null);
  }
});
