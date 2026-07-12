import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Search, Loader2, CaseSensitive, FileText, Folder, ChevronRight, ChevronDown } from 'lucide-react';
import { useEditorStore, SearchResultItem } from '../store/editorStore';
import { searchFiles, openFile } from '../utils/fileOps';
import Tooltip from './ui/Tooltip';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';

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
          <mark key={i} className="bg-yellow-400/80 dark:bg-yellow-500/50 text-gray-900 dark:text-gray-100 rounded-sm px-0.5">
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

  // 打开时自动聚焦
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, []);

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
        const tab = tabs.find((t) => t.name === result.file_name);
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

  // Escape 关闭弹窗
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeGlobalSearch();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [closeGlobalSearch]);

  const grouped = useMemo(() => groupByFile(globalSearchResults), [globalSearchResults]);
  const fileCount = grouped.size;
  const resultCount = globalSearchResults.length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh]">
      {/* 遮罩 */}
      <FocusSafeBackdrop
        className="absolute inset-0 bg-black/40 dark:bg-black/50"
        onDismiss={closeGlobalSearch}
      />

      {/* 弹窗主体 */}
      <div
        className="relative flex flex-col w-[640px] max-w-[90vw] max-h-[65vh] rounded-lg shadow-2xl border border-gray-200 dark:border-[#3a3a3a] bg-white dark:bg-[#252526] animate-fade-in overflow-hidden"
      >
        {/* 搜索输入区 */}
        <div className="shrink-0 px-4 pt-4 pb-3">
          {/* 搜索框 */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-gray-300 dark:border-[#444] bg-white dark:bg-[#1e1e1e] focus-within:border-blue-500 dark:focus-within:border-blue-500 transition-colors shadow-sm">
            <Search className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={globalSearchQuery}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="在文件中查找…"
              className="flex-1 min-w-0 bg-transparent text-sm text-gray-800 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 outline-none"
            />
            {globalSearchLoading && <Loader2 className="w-4 h-4 text-gray-400 animate-spin shrink-0" />}
            <Tooltip content={caseSensitive ? '区分大小写（已开启）' : '区分大小写（已关闭）'}>
              <FocusSafeButton
                onClick={toggleCaseSensitive}
                className={`flex items-center justify-center w-7 h-7 rounded transition-colors ${
                  caseSensitive
                    ? 'text-blue-500 bg-blue-500/15'
                    : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#333]'
                }`}
              >
                <CaseSensitive className="w-3.5 h-3.5" />
              </FocusSafeButton>
            </Tooltip>
          </div>

          {/* 搜索范围 */}
          <div className="flex items-center gap-2 mt-2.5 text-xs">
            <FocusSafeButton
              onClick={toggleScope}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded transition-colors ${
                searchScope === 'folder'
                  ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
              }`}
            >
              {searchScope === 'folder' ? (
                <Folder className="w-3 h-3" />
              ) : (
                <FileText className="w-3 h-3" />
              )}
              <span>{searchScope === 'folder' ? '文件夹' : '已打开文件'}</span>
            </FocusSafeButton>
            <span className="text-gray-400 dark:text-gray-600">·</span>
            <span className="text-gray-500 dark:text-gray-400 truncate">
              {searchScope === 'folder'
                ? (folderPath ? folderPath.split('/').filter(Boolean).pop() : '未打开文件夹')
                : `${tabs.length} 个文件`}
            </span>
            {globalSearchQuery && !globalSearchLoading && (
              <>
                <span className="text-gray-400 dark:text-gray-600 ml-auto shrink-0">·</span>
                <span className="text-gray-500 dark:text-gray-400 shrink-0">
                  {fileCount} 个文件 · {resultCount} 个结果
                </span>
              </>
            )}
          </div>
        </div>

        {/* 分隔线 */}
        {globalSearchResults.length > 0 && (
          <div className="shrink-0 h-px bg-gray-200 dark:bg-[#3a3a3a]" />
        )}

        {/* 搜索结果列表 */}
        <div ref={resultsRef} className="flex-1 min-h-0 overflow-y-auto">
          {Array.from(grouped.entries()).map(([filePath, items]) => {
            const collapsed = collapsedFiles.has(filePath);
            const fileName = items[0]?.file_name || filePath.split('/').pop() || filePath;

            return (
              <div key={filePath}>
                {/* 文件标题行 */}
                <FocusSafeButton
                  onClick={() => toggleCollapse(filePath)}
                  className="flex items-center gap-1.5 w-full px-4 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-[#2a2a2a] transition-colors sticky top-0 bg-white dark:bg-[#252526] z-10"
                >
                  {collapsed ? (
                    <ChevronRight className="w-3 h-3 text-gray-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-gray-400 shrink-0" />
                  )}
                  <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300 truncate">
                    {fileName}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500 ml-1 shrink-0 bg-gray-100 dark:bg-[#333] px-1.5 py-0.5 rounded-full">
                    {items.length}
                  </span>
                </FocusSafeButton>

                {/* 匹配行 */}
                {!collapsed && (
                  <div>
                    {items.map((item, idx) => (
                      <FocusSafeButton
                        key={`${filePath}-${item.line_number}-${idx}`}
                        onClick={() => handleResultClick(item)}
                        className="flex items-center gap-2 w-full px-4 pl-10 py-1 text-left hover:bg-blue-50 dark:hover:bg-[#2a2d3e] transition-colors group"
                      >
                        <span className="shrink-0 text-[11px] text-gray-400 dark:text-gray-500 w-8 text-right tabular-nums font-mono">
                          {item.line_number}
                        </span>
                        <span className="text-xs text-gray-700 dark:text-gray-300 truncate font-mono leading-5">
                          <HighlightedText
                            text={item.line_content}
                            query={globalSearchQuery}
                            caseSensitive={caseSensitive}
                          />
                        </span>
                      </FocusSafeButton>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* 空状态 */}
          {globalSearchQuery && !globalSearchLoading && resultCount === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400 dark:text-gray-500">
              <Search className="w-8 h-8 mb-2 opacity-30" />
              <span className="text-sm">未找到匹配结果</span>
            </div>
          )}
          {!globalSearchQuery && (
            <div className="flex flex-col items-center justify-center py-12 text-gray-400 dark:text-gray-500">
              <Search className="w-8 h-8 mb-2 opacity-30" />
              <span className="text-sm">输入关键词搜索所有文件</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default GlobalSearch;
