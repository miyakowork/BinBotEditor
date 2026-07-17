import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { SearchQuery } from '@codemirror/search';
import { getSearchMatchSummary } from '../src/editor/searchMatchSummary.ts';

test('counts search matches and identifies the active selection', () => {
  const state = EditorState.create({
    doc: 'user admin\nuser reader\n',
    selection: { anchor: 11, head: 15 },
  });

  assert.deepEqual(
    getSearchMatchSummary(state, new SearchQuery({ search: 'user' })),
    { active: 2, total: 2 },
  );
});

test('returns no match summary for empty or invalid queries', () => {
  const state = EditorState.create({ doc: 'user' });
  assert.deepEqual(
    getSearchMatchSummary(state, new SearchQuery({ search: '' })),
    { active: 0, total: 0 },
  );
  assert.deepEqual(
    getSearchMatchSummary(state, new SearchQuery({ search: '[', regexp: true })),
    { active: 0, total: 0 },
  );
});
