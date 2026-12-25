import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { foldEffect, unfoldEffect } from '@codemirror/language';
import { json } from '@codemirror/lang-json';
import { javascript } from '@codemirror/lang-javascript';
import { codeFoldTarget, editorFoldGutter } from '../src/editor/foldGutter.ts';
import { activeIndentGuides } from '../src/editor/whitespace.ts';

const data = `{
  "work_summary": {
    "query_used_skills": [
      {
        "name": "ignore ] and } here"
      },

      {
        "id": 2
      }
    ],
    "other": []
  }
}`;
const editor = (doc = data) => EditorState.create({ doc, extensions: [json(), editorFoldGutter()] });

function guides(state: EditorState, row: number, visible?: number[], offset = 0) {
  const anchor = state.doc.line(row).from + offset;
  return readGuides(state.update({ selection: { anchor } }).state, visible);
}

function readGuides(state: EditorState, visible?: number[]) {
  const rows = visible ?? Array.from({ length: state.doc.lines }, (_, i) => i + 1);
  const guides = activeIndentGuides(state, rows.map(n => state.doc.line(n)));
  const result: [number, string][] = [];
  guides.between(0, state.doc.length, (from, _to, value) => {
    assert.ok('data-active-indent' in value.spec.attributes);
    result.push([state.doc.lineAt(from).number, value.spec.attributes.style]);
  });
  return result;
}

const expected = (column: number, ...rows: number[]) => rows.map(row => [row, '--cm-active-column:' + column]);

test('field name, opening bracket and closing row all highlight only the array guide', () => {
  const state = editor();
  const array = expected(4, 4, 5, 6, 7, 8, 9, 10);
  assert.deepEqual(guides(state, 3, undefined, 10), array);
  assert.deepEqual(guides(state, 3, undefined, state.doc.line(3).length), array);
  assert.deepEqual(guides(state, 11), array);
  assert.deepEqual(guides(state, 7), array);
});

test('a whole-line selection ending at the next line start stays with the selected field', () => {
  const state = editor();
  const anchor = state.doc.line(3).from, head = state.doc.line(4).from;
  for (const selection of [{ anchor, head }, { anchor: head, head: anchor }]) {
    assert.deepEqual(readGuides(state.update({ selection }).state, [4, 5]), expected(4, 4, 5));
  }
});

test('entering a nested value switches to its own scope and ignores bracket text in strings', () => {
  const state = editor();
  for (const row of [4, 5, 6]) assert.deepEqual(guides(state, row), expected(6, 5));
  assert.deepEqual(guides(state, 9), expected(6, 9));
  assert.deepEqual(guides(state, 3, [6, 7, 8]), expected(4, 6, 7, 8));
});

test('folding and reopening a field hides and restores its guide', () => {
  const state = editor();
  const target = codeFoldTarget(state, state.doc.line(3));
  assert.ok(target);
  const folded = state.update({ effects: foldEffect.of(target) }).state;
  assert.deepEqual(guides(folded, 3), []);
  assert.deepEqual(guides(folded, 2, [1, 2, 3, 12, 13, 14]), expected(2, 3, 12));
  const restored = folded.update({ effects: unfoldEffect.of(target) }).state;
  assert.deepEqual(guides(restored, 3), guides(state, 3));
});

test('columns use actual indentation including mixed tabs and spaces, without drawing over text', () => {
  const doc = '{\n \t  "items": [\n\t\t\t1,\n2,\n\n\t\t\t3\n \t  ]\n}';
  for (const tabSize of [4, 8]) {
    const state = EditorState.create({ doc, extensions: [json(), EditorState.tabSize.of(tabSize)] });
    assert.deepEqual(guides(state, 2), expected(tabSize + 2, 3, 5, 6));
  }
});

test('unpaired, single-line and adjacent brackets do not produce stray guides', () => {
  for (const doc of ['[\n  1,\n  2', '[1, 2]', '{\n}', '"[not a scope]"']) {
    assert.deepEqual(guides(editor(doc), 1), []);
  }
  const state = EditorState.create({ doc: 'function run() {\n  return true\n}', extensions: [javascript()] });
  assert.deepEqual(guides(state, 1), expected(0, 2));
});
