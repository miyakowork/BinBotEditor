import { useState, useCallback, useRef, useMemo } from 'react';
import { Search, Loader2, CaseSensitive, FileText, Folder, ChevronRight, ChevronDown } from 'lucide-react';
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

/** 高亮匹配文本 */
function HighlightedText({ text, query, caseSensitive }: { text: string; query: string; caseSensitive: boolean }) {
  if (!query) return <span>{text}</span>;
  const flags = caseSensitive ? 'g' : 'gi';
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, flags));
  return (
    <span>
      {parts.map((part, i) =>
        (caseSensitive ? part === query : part.toLowerCase() === query.toLowerCase()) ? (
          <mark key={i} className="bg-yellow-400/80 dark:bg-yellow-500/50 text-foreground rounded-sm px-0.5">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
}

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
    debounceRef.current = setTimeout(() => doSearch(val, caseSensitive, searchScope), 300);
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
      <DialogContent initialFocus={inputRef} className="top-[12vh] flex max-h-[65vh] w-[640px] max-w-[90vw] translate-y-0 flex-col overflow-hidden">
        <DialogTitle className="sr-only">在文件中查找</DialogTitle>
        {/* 搜索输入区 */}
        <div className="shrink-0 px-4 pt-4 pb-3">
          {/* 搜索框 */}
          <div className="flex items-center gap-2 rounded-lg border border-input bg-background px-3 py-1.5 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" />
            <Input
              ref={inputRef}
              type="text"
              value={globalSearchQuery}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="在文件中查找…"
              aria-label="在文件中查找"
              className="h-7 flex-1 border-0 bg-transparent px-0 focus-visible:ring-0"
            />
            {globalSearchLoading && <Loader2 className="w-4 h-4 text-muted-foreground animate-spin shrink-0" />}
            <Tooltip content={caseSensitive ? '区分大小写（已开启）' : '区分大小写（已关闭）'}>
              <FocusSafeButton
                variant="ghost"
                size="icon"
                aria-label="区分大小写"
                aria-pressed={caseSensitive}
                onClick={toggleCaseSensitive}
                className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
              >
                <CaseSensitive className="w-3.5 h-3.5" />
              </FocusSafeButton>
            </Tooltip>
          </div>

          {/* 搜索范围 */}
          <div className="flex items-center gap-2 mt-2.5 text-xs">
            <FocusSafeButton
              variant="secondary"
              size="sm"
              onClick={toggleScope}
              className="bg-accent text-accent-foreground"
            >
              {searchScope === 'folder' ? (
                <Folder className="w-3 h-3" />
              ) : (
                <FileText className="w-3 h-3" />
              )}
              <span>{searchScope === 'folder' ? '文件夹' : '已打开文件'}</span>
            </FocusSafeButton>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground truncate">
              {searchScope === 'folder'
                ? (folderPath ? folderPath.split('/').filter(Boolean).pop() : '未打开文件夹')
                : `${tabs.length} 个文件`}
            </span>
            {globalSearchQuery && !globalSearchLoading && (
              <>
                <span className="text-muted-foreground ml-auto shrink-0">·</span>
                <span className="text-muted-foreground shrink-0">
                  {fileCount} 个文件 · {resultCount} 个结果
                </span>
              </>
            )}
          </div>
        </div>

        {/* 分隔线 */}
        {globalSearchResults.length > 0 && (
          <div className="shrink-0 h-px bg-border" />
        )}

        {/* 搜索结果列表 */}
        <div ref={resultsRef} className="flex-1 min-h-0 overflow-y-auto">
          {Array.from(grouped.entries()).map(([filePath, items]) => {
            const collapsed = collapsedFiles.has(filePath);
            const fileName = items[0]?.file_name || filePath.split('/').pop() || filePath;

            return (
              <div key={filePath}>
                {/* 文件标题行 */}
                <FocusSafeNavigationItem
                  onClick={() => toggleCollapse(filePath)}
                  className="flex items-center gap-1.5 w-full px-4 py-1.5 text-left hover:bg-secondary transition-colors sticky top-0 bg-popover z-10"
                >
                  {collapsed ? (
                    <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                  )}
                  <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-sm font-medium text-foreground truncate">
                    {fileName}
                  </span>
                  <span className="text-xs text-muted-foreground ml-1 shrink-0 bg-secondary px-1.5 py-0.5 rounded-full">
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
                        className="flex items-center gap-2 w-full px-4 pl-10 py-1 text-left hover:bg-accent transition-colors group"
                      >
                        <span className="shrink-0 text-[11px] text-muted-foreground w-8 text-right tabular-nums font-mono">
                          {item.line_number}
                        </span>
                        <span className="text-xs text-foreground truncate font-mono leading-5">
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
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Search className="w-8 h-8 mb-2 opacity-30" />
              <span className="text-sm">未找到匹配结果</span>
            </div>
          )}
          {!globalSearchQuery && (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Search className="w-8 h-8 mb-2 opacity-30" />
              <span className="text-sm">输入关键词搜索所有文件</span>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default GlobalSearch;
