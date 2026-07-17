import type { EditorState } from '@codemirror/state';
import type { SearchQuery } from '@codemirror/search';

export interface SearchMatchSummary {
  active: number;
  total: number;
}

export function getSearchMatchSummary(
  state: EditorState,
  query: SearchQuery,
): SearchMatchSummary {
  if (!query.search || !query.valid) return { active: 0, total: 0 };

  const selection = state.selection.main;
  const cursor = query.getCursor(state);
  let active = 0;
  let total = 0;
  for (let match = cursor.next(); !match.done; match = cursor.next()) {
    total += 1;
    if (match.value.from === selection.from && match.value.to === selection.to) active = total;
  }
  return { active, total };
}
