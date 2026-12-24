import { isFileTab } from '../utils/workspaceTabs';
import { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Loader2, CaseSensitive, FileText, ChevronRight, ChevronDown } from 'lucide-react';
import { useEditorStore, SearchResultItem } from '../store/editorStore';
import { searchFiles, openFile } from '../utils/fileOps';
import {
  groupByFile, MAX_SEARCH_RESULTS, scheduleSearch, searchOpenTabs, visitSearchResult,
} from '../utils/globalSearch';
import Tooltip from './ui/Tooltip';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';

/** 高亮匹配文本（焦点蓝浅底） */
function HighlightedText({ text, query, caseSensitive }: { text: string; query: string; caseSensitive: boolean }) {
  if (!query) return <span>{text}</span>;
  const flags = caseSensitive ? 'g' : 'gi';
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, flags));
  return (
    <span>
      {parts.map((part, i) =>
        (caseSensitive ? part === query : part.toLowerCase() === query.toLowerCase()) ? (
          <mark key={i} className="rounded-[2px] bg-ring/25 px-0.5 text-foreground">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
}

const KBD = 'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[3px] border border-input px-1 font-mono text-[10px] text-muted-foreground';

function GlobalSearch() {
  const folderPath = useEditorStore((s) => s.folderPath);
  const tabs = useEditorStore((s) => s.tabs);
  const globalSearchQuery = useEditorStore((s) => s.globalSearchQuery);
  const globalSearchResults = useEditorStore((s) => s.globalSearchResults);
  const globalSearchLoading = useEditorStore((s) => s.globalSearchLoading);
  const setGlobalSearchQuery = useEditorStore((s) => s.setGlobalSearchQuery);
  const setGlobalSearchResults = useEditorStore((s) => s.setGlobalSearchResults);
  const setGlobalSearchLoading = useEditorStore((s) => s.setGlobalSearchLoading);
  const closeGlobalSearch = useEditorStore((s) => s.closeGlobalSearch);

  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchScope, setSearchScope] = useState<'folder' | 'tabs'>(folderPath ? 'folder' : 'tabs');
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selection = useRef(0);
  const root = searchScope === 'folder' ? folderPath : null;
  const searchableTabs = root ? null : tabs;

  useEffect(() => {
    setGlobalSearchResults([]);
    setCollapsedFiles(new Set());
    setError(null);
    setTruncated(false);
    const query = globalSearchQuery;
    setGlobalSearchLoading(Boolean(query.trim()));
    if (!query.trim()) return;

    const cancel = scheduleSearch(
      240,
      () => root
        ? searchFiles(root, query, caseSensitive)
        : searchOpenTabs(searchableTabs ?? [], query, caseSensitive),
      (page) => {
        setGlobalSearchResults(page.results);
        setTruncated(page.truncated);
        setGlobalSearchLoading(false);
      },
      () => {
        setError('搜索失败，请检查文件夹是否仍可访问。');
        setGlobalSearchLoading(false);
      },
    );
    return () => {
      cancel();
      selection.current++;
      setGlobalSearchLoading(false);
    };
  }, [globalSearchQuery, caseSensitive, root, searchableTabs, setGlobalSearchLoading, setGlobalSearchResults]);

  const handleResultClick = async (result: SearchResultItem) => {
    const token = ++selection.current;
    const isCurrent = () => selection.current === token && useEditorStore.getState().globalSearchOpen;
    try {
      await visitSearchResult(result, openFile, isCurrent);
    } catch {
      if (isCurrent()) setError(result.tabId ? '该标签已关闭，请重新搜索。' : '文件打开失败，请检查文件是否仍可访问。');
    }
  };

  const toggleCollapse = (filePath: string) => {
    setCollapsedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) next.delete(filePath);
      else next.add(filePath);
      return next;
    });
  };

  const grouped = useMemo(() => groupByFile(globalSearchResults), [globalSearchResults]);
  const fileCount = grouped.size;
  const resultCount = globalSearchResults.length;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) closeGlobalSearch(); }}>
      <DialogContent initialFocus={inputRef} className="search-dialog top-[86px] flex max-h-[65vh] w-[680px] max-w-[90vw] translate-y-0 flex-col overflow-hidden p-0">
        <DialogTitle className="sr-only">在文件中查找</DialogTitle>

        {/* 搜索输入行 */}
        <div className="flex h-[50px] shrink-0 items-center gap-2.5 border-b border-border px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            type="text"
            value={globalSearchQuery}
            onChange={(e) => setGlobalSearchQuery(e.target.value)}
            placeholder="在文件中查找…"
            aria-label="在文件中查找"
            className="h-full flex-1 rounded-none border-0 bg-transparent px-0 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0"
          />
          {globalSearchLoading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
          <Tooltip content={caseSensitive ? '区分大小写（已开启）' : '区分大小写（已关闭）'}>
            <FocusSafeButton
              variant="ghost"
              size="icon"
              aria-label="区分大小写"
              aria-pressed={caseSensitive}
              onClick={() => setCaseSensitive((current) => !current)}
              className="aria-pressed:bg-secondary aria-pressed:text-foreground"
            >
              <CaseSensitive className="h-3.5 w-3.5" />
            </FocusSafeButton>
          </Tooltip>
          <kbd className={KBD}>esc</kbd>
        </div>

        {/* 范围 + 结果计数 */}
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2 text-xs">
          <FocusSafeButton
            variant="plain"
            size="plain"
            onClick={() => setSearchScope((current) => current === 'folder' ? 'tabs' : 'folder')}
            disabled={!folderPath}
            title="切换搜索范围"
            className="press-key relative h-6 rounded-none px-0 text-xs text-foreground after:absolute after:left-0 after:right-0 after:-bottom-[5px] after:h-0.5 after:bg-primary"
          >
            {root ? '文件夹' : '已打开文件'}
          </FocusSafeButton>
          <span className="truncate text-muted-foreground">
            {root
              ? root.split(/[\\/]/).filter(Boolean).pop()
              : `${tabs.filter(isFileTab).length} 个文件`}
          </span>
          {globalSearchQuery.trim() && !globalSearchLoading && !error && (
            <span className="ml-auto shrink-0 font-mono text-[10.5px] text-dim">
              {fileCount} 个文件 · {resultCount} 个结果
            </span>
          )}
        </div>

        {error && (
          <div role="alert" className="shrink-0 border-b border-border px-4 py-2 text-xs text-destructive">
            {error}
          </div>
        )}
        {!globalSearchLoading && resultCount >= MAX_SEARCH_RESULTS && (
          <div role="status" className="shrink-0 border-b border-border px-4 py-2 text-xs text-muted-foreground">
            {truncated ? `仅显示前 ${resultCount} 条匹配，请缩小搜索范围。` : `已达到显示上限（${resultCount} 条）。`}
          </div>
        )}

        {/* 搜索结果列表 */}
        <div ref={resultsRef} className="flex-1 min-h-0 overflow-y-auto">
          {Array.from(grouped.entries()).map(([filePath, items]) => {
            const collapsed = collapsedFiles.has(filePath);
            const fileName = items[0]?.file_name || filePath.split(/[\\/]/).pop() || filePath;

            return (
              <div key={filePath}>
                {/* 文件标题行 */}
                <FocusSafeNavigationItem
                  onClick={() => toggleCollapse(filePath)}
                  title={items[0].file_path || fileName}
                  className="sticky top-0 z-10 flex h-[30px] w-full items-center gap-1.5 border-b border-border/60 bg-muted px-4 text-left transition-colors duration-[var(--motion-base)] hover:bg-secondary"
                >
                  {collapsed ? (
                    <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
                  )}
                  <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate text-[12px] font-medium text-foreground">
                    {fileName}
                  </span>
                  <span className="ml-auto shrink-0 rounded-[3px] border border-input px-1 font-mono text-[10px] leading-4 text-muted-foreground">
                    {items.length}
                  </span>
                </FocusSafeNavigationItem>

                {/* 匹配行 */}
                {!collapsed && (
                  <div>
                    {items.map((item, idx) => (
                      <FocusSafeNavigationItem
                        key={`${filePath}-${item.line_number}-${idx}`}
                        onClick={() => handleResultClick(item)}
                        className="group flex w-full items-center gap-2.5 py-1 pl-9 pr-4 text-left transition-colors duration-[var(--motion-base)] hover:bg-secondary"
                      >
                        <span className="w-6 shrink-0 text-right font-mono text-[10.5px] tabular-nums text-dim">
                          {item.line_number}
                        </span>
                        <span className="truncate font-mono text-[11.5px] leading-5 text-foreground">
                          <HighlightedText
                            text={item.line_content}
                            query={globalSearchQuery}
                            caseSensitive={caseSensitive}
                          />
                        </span>
                      </FocusSafeNavigationItem>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* 空状态 */}
          {globalSearchQuery.trim() && !globalSearchLoading && !error && resultCount === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
              <Search className="h-7 w-7 text-dim" />
              <span className="text-[13px] font-semibold text-foreground">没有匹配结果</span>
              <span className="text-[11px] text-dim">试试更短的关键词，或关闭「区分大小写」</span>
            </div>
          )}
          {!globalSearchQuery.trim() && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
              <Search className="h-7 w-7 text-dim" />
              <span className="text-[13px] font-semibold text-foreground">在文件中查找</span>
              <span className="text-[11px] text-dim">输入关键词，搜索当前文件夹或已打开的文件</span>
            </div>
          )}
        </div>

        {/* 底部键帽提示 */}
        <div className="flex h-9 shrink-0 items-center gap-1.5 border-t border-border px-4 text-[11.5px] text-muted-foreground">
          <kbd className={KBD}>↑</kbd>
          <kbd className={KBD}>↓</kbd>
          <span>选择</span>
          <kbd className={KBD}>↵</kbd>
          <span>打开</span>
          <span className="flex-1" />
          <kbd className={KBD}>esc</kbd>
          <span>关闭</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default GlobalSearch;
