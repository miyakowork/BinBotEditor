import { isFileTab, type WorkspaceTab } from './workspaceTabs.ts';
import { useEditorStore, type SearchResultItem } from '../store/editorStore.ts';
import { pathKey, samePath } from './filePath.ts';

export const MAX_SEARCH_RESULTS = 2000;

export interface SearchPage {
  results: SearchResultItem[];
  truncated: boolean;
}

/** Only an additional matching line proves there were more hits than we returned. */
export function searchOpenTabs(tabs: WorkspaceTab[], query: string, caseSensitive: boolean): SearchPage {
  const results: SearchResultItem[] = [];
  if (!query.trim()) return { results, truncated: false };
  const needle = caseSensitive ? query : query.toLowerCase();
  for (const tab of tabs) {
    if (!isFileTab(tab)) continue;
    const lines = tab.content.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!(caseSensitive ? line : line.toLowerCase()).includes(needle)) continue;
      if (results.length === MAX_SEARCH_RESULTS) return { results, truncated: true };
      results.push({
        tabId: tab.id,
        file_path: tab.path ?? '',
        file_name: tab.name,
        line_number: i + 1,
        line_content: line.trimStart().slice(0, 300),
      });
    }
  }
  return { results, truncated: false };
}

export function groupByFile(results: SearchResultItem[]): Map<string, SearchResultItem[]> {
  const groups = new Map<string, SearchResultItem[]>();
  for (const result of results) {
    const key = result.tabId ? `tab:${result.tabId}` : pathKey(result.file_path);
    const group = groups.get(key);
    if (group) group.push(result);
    else groups.set(key, [result]);
  }
  return groups;
}

/** The command palette previews a handful of unique files, not individual lines. */
export function previewFiles(page: SearchPage, limit = 6) {
  const seen = new Set<string>();
  const files: { path: string; name: string }[] = [];
  for (const result of page.results) {
    const key = pathKey(result.file_path);
    if (seen.has(key)) continue;
    if (files.length >= limit) return { files, limited: true };
    seen.add(key);
    files.push({ path: result.file_path, name: result.file_name });
  }
  return { files, limited: page.truncated };
}

/** Cancel both a pending debounce and the delivery of an in-flight native search. */
export function scheduleSearch(
  delay: number,
  run: () => SearchPage | Promise<SearchPage>,
  onResults: (page: SearchPage) => void,
  onError: (error: unknown) => void,
) {
  let cancelled = false;
  const timer = setTimeout(async () => {
    try {
      const page = await run();
      if (!cancelled) onResults(page);
    } catch (error) {
      if (!cancelled) onError(error);
    }
  }, delay);
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}

/** Tab hits always refer to the original buffer, even after a rename or first save. */
export async function visitSearchResult(
  result: SearchResultItem,
  openFile: typeof import('./fileOps').openFile,
  isCurrent: () => boolean,
) {
  const state = useEditorStore.getState();
  const existing = state.tabs.find((tab) =>
    result.tabId ? tab.id === result.tabId : samePath(tab.path, result.file_path),
  );
  if (existing) {
    state.setActiveTab(existing.id);
  } else {
    if (result.tabId || !result.file_path) throw new Error('该标签已关闭，请重新搜索。');
    const file = await openFile(result.file_path);
    if (!isCurrent() || useEditorStore.getState().activeTabId !== state.activeTabId) return;
    state.addTab(file);
  }
  state.setPendingGoToLine(result.line_number, result.column_number);
  state.closeGlobalSearch();
}
