import { useState, useCallback, useRef, useMemo } from 'react';
import { Search, Loader2, CaseSensitive, FileText, ChevronRight, ChevronDown } from 'lucide-react';
import { useEditorStore, SearchResultItem } from '../store/editorStore';
import { searchFiles, openFile } from '../utils/fileOps';
import Tooltip from './ui/Tooltip';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';

/** 按文件路径分组搜索结果 */
function groupByFile(results: SearchResultItem[]): Map<string, SearchResultItem[]> {
  const map = new Map<string, SearchResultItem[]>();
  for (const r of results) {
    const arr = map.get(r.file_path);
    if (arr) arr.push(r);
    else map.set(r.file_path, [r]);
  }
  return map;
}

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
  const addTab = useEditorStore((s) => s.addTab);
  const globalSearchQuery = useEditorStore((s) => s.globalSearchQuery);
  const globalSearchResults = useEditorStore((s) => s.globalSearchResults);
  const globalSearchLoading = useEditorStore((s) => s.globalSearchLoading);
  const setGlobalSearchQuery = useEditorStore((s) => s.setGlobalSearchQuery);
  const setGlobalSearchResults = useEditorStore((s) => s.setGlobalSearchResults);
  const setGlobalSearchLoading = useEditorStore((s) => s.setGlobalSearchLoading);
  const closeGlobalSearch = useEditorStore((s) => s.closeGlobalSearch);
  const setPendingGoToLine = useEditorStore((s) => s.setPendingGoToLine);

  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchScope, setSearchScope] = useState<'folder' | 'tabs'>('folder');
  const [collapsedFiles, setCollapsedFiles] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // 搜索逻辑
  const doSearch = useCallback(
    async (query: string, cs: boolean, scope: 'folder' | 'tabs') => {
      if (!query.trim()) { setGlobalSearchResults([]); return; }
      setGlobalSearchLoading(true);
      try {
        if (scope === 'folder' && folderPath) {
          const results = await searchFiles(folderPath, query, cs);
          setGlobalSearchResults(results);
        } else {
          const results: SearchResultItem[] = [];
          const q = cs ? query : query.toLowerCase();
          for (const tab of tabs) {
            const lines = tab.content.split('\n');
            for (let i = 0; i < lines.length; i++) {
              const line = lines[i];
              const match = cs ? line.includes(q) : line.toLowerCase().includes(q);
              if (match) {
                results.push({
                  file_path: tab.path || tab.name,
                  file_name: tab.name,
                  line_number: i + 1,
                  line_content: line.trimStart().slice(0, 300),
                });
              }
              if (results.length >= 2000) break;
            }
            if (results.length >= 2000) break;
          }
          setGlobalSearchResults(results);
        }
      } catch (err) {
        console.error('Search failed:', err);
        setGlobalSearchResults([]);
      } finally {
        setGlobalSearchLoading(false);
      }
    },
    [folderPath, tabs, setGlobalSearchResults, setGlobalSearchLoading],
  );

  const handleQueryChange = (val: string) => {
    setGlobalSearchQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(val, caseSensitive, searchScope), 240);
  };

  const toggleCaseSensitive = () => {
    const next = !caseSensitive;
    setCaseSensitive(next);
    if (globalSearchQuery.trim()) {
      setTimeout(() => doSearch(globalSearchQuery, next, searchScope), 0);
    }
  };

  const toggleScope = () => {
    const next = searchScope === 'folder' ? 'tabs' : 'folder';
    setSearchScope(next);
    if (globalSearchQuery.trim()) {
      setTimeout(() => doSearch(globalSearchQuery, caseSensitive, next), 0);
    }
  };

  // 点击结果：打开文件 + 跳转行 + 关闭弹窗
  const handleResultClick = async (result: SearchResultItem) => {
    closeGlobalSearch();
    try {
      if (result.file_path && !result.file_path.startsWith('untitled')) {
        const fileData = await openFile(result.file_path);
        addTab(fileData);
      } else {
        const tab = tabs.find((candidate) => candidate.name === result.file_name);
        if (tab) addTab({ name: tab.name, path: tab.path, content: tab.content, language: tab.language });
      }
      // 延迟设置跳转，等 Editor 挂载完成
      setTimeout(() => setPendingGoToLine(result.line_number), 100);
    } catch (err) {
      console.error('Failed to open file from search:', err);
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
      <DialogContent initialFocus={inputRef} className="top-[86px] flex max-h-[65vh] w-[680px] max-w-[90vw] translate-y-0 flex-col overflow-hidden p-0">
        <DialogTitle className="sr-only">在文件中查找</DialogTitle>

        {/* 搜索输入行 */}
        <div className="flex h-[50px] shrink-0 items-center gap-2.5 border-b border-border px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            ref={inputRef}
            type="text"
            value={globalSearchQuery}
            onChange={(e) => handleQueryChange(e.target.value)}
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
              onClick={toggleCaseSensitive}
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
            onClick={toggleScope}
            title="切换搜索范围"
            className="press-key relative h-6 rounded-none px-0 text-xs text-foreground after:absolute after:left-0 after:right-0 after:-bottom-[5px] after:h-0.5 after:bg-primary"
          >
            {searchScope === 'folder' ? '文件夹' : '已打开文件'}
          </FocusSafeButton>
          <span className="truncate text-muted-foreground">
            {searchScope === 'folder'
              ? (folderPath ? folderPath.split(/[\\/]/).filter(Boolean).pop() : '未打开文件夹')
              : `${tabs.length} 个文件`}
          </span>
          {globalSearchQuery && !globalSearchLoading && (
            <span className="ml-auto shrink-0 font-mono text-[10.5px] text-dim">
              {fileCount} 个文件 · {resultCount} 个结果
            </span>
          )}
        </div>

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
          {globalSearchQuery && !globalSearchLoading && resultCount === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-muted-foreground">
              <Search className="h-7 w-7 text-dim" />
              <span className="text-[13px] font-semibold text-foreground">没有匹配结果</span>
              <span className="text-[11px] text-dim">试试更短的关键词，或关闭「区分大小写」</span>
            </div>
          )}
          {!globalSearchQuery && (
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
