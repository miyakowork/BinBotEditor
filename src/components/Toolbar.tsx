import { Sun, Moon, Settings, PanelLeft, FolderOpen, Search, Plus, Blocks, FileCode2 } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { toggleThemeAnimated } from '../utils/theme';
import { isFileTab, type TabWorkspace } from '../types';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';

interface ToolbarProps {
  onOpenFolder?: () => void;
  onOpenTools?: () => void;
  onNewFile?: () => void;
  onToggleSidebar?: () => void;
}

function Toolbar({ onOpenFolder, onOpenTools, onNewFile, onToggleSidebar }: ToolbarProps) {
  const theme = useEditorStore((s) => s.theme);
  const tabs = useEditorStore((s) => s.tabs);
  const activeWorkspace = useEditorStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useEditorStore((s) => s.setActiveWorkspace);
  const openSettings = useSettingsStore((s) => s.openSettings);
  const openGlobalSearch = useEditorStore((s) => s.openGlobalSearch);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const handleToggleSidebar = onToggleSidebar ?? toggleSidebar;
  const fileTabCount = tabs.filter(isFileTab).length;
  const toolTabCount = tabs.length - fileTabCount;
  const hasDirtyFiles = tabs.some((tab) => isFileTab(tab) && tab.isDirty);
  const hasVisitedToolsWorkspace = useRef(false);

  useEffect(() => {
    if (activeWorkspace === 'tools') hasVisitedToolsWorkspace.current = true;
  }, [activeWorkspace]);

  const activateWorkspace = useCallback((workspace: TabWorkspace) => {
    if (workspace === 'tools') {
      const shouldCreateFirstTool = !hasVisitedToolsWorkspace.current && toolTabCount === 0 && Boolean(onOpenTools);
      hasVisitedToolsWorkspace.current = true;
      if (shouldCreateFirstTool) {
        onOpenTools?.();
        return;
      }
    }
    setActiveWorkspace(workspace);
  }, [onOpenTools, setActiveWorkspace, toolTabCount]);

  const handleWorkspaceKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    workspace: TabWorkspace,
  ) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextWorkspace = event.key === 'ArrowLeft' || event.key === 'Home'
      ? 'files'
      : event.key === 'ArrowRight' || event.key === 'End'
        ? 'tools'
        : workspace;
    activateWorkspace(nextWorkspace);
    event.currentTarget
      .closest('[role="tablist"]')
      ?.querySelector<HTMLButtonElement>(`[data-workspace="${nextWorkspace}"]`)
      ?.focus({ preventScroll: true });
  };

  // 从按钮中心发起圆形扩散的主题切换动效。
  const handleToggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    toggleThemeAnimated({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  return (
    <div
      data-tauri-drag-region
      className="flex items-center h-11 shrink-0 bg-gray-50 dark:bg-[#1e1e1e] border-b border-gray-200 dark:border-[#2d2d2d] select-none transition-colors duration-200"
    >
      {/* macOS traffic-light spacer */}
      <div className="shrink-0 w-[80px] h-full" />

      {/* Left toolbar icons */}
      <div className="flex items-center gap-0.5">
        <Tooltip content="切换侧边栏">
          <FocusSafeButton
            onClick={handleToggleSidebar}
            restoreFocus="editor"
            className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
          >
            <PanelLeft className="w-4 h-4" />
          </FocusSafeButton>
        </Tooltip>
        {onOpenFolder && (
          <Tooltip content="打开文件夹">
            <FocusSafeButton
              onClick={onOpenFolder}
              className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
            >
              <FolderOpen className="w-4 h-4" />
            </FocusSafeButton>
          </Tooltip>
        )}
        {onOpenTools && (
          <Tooltip content="常用工具">
            <FocusSafeButton
              onClick={onOpenTools}
              className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
            >
              <Blocks className="w-4 h-4" />
            </FocusSafeButton>
          </Tooltip>
        )}
        {/* 没有打开任何文件时，新建文件按钮跟在“打开文件夹”后面 */}
        {onNewFile && tabs.length === 0 && (
          <Tooltip content="新建文件">
            <FocusSafeButton
              onClick={onNewFile}
              className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
            >
              <Plus className="w-4 h-4" />
            </FocusSafeButton>
          </Tooltip>
        )}
      </div>

      {/* Workspace level — concrete file/tool tabs stay in the row below. */}
      <div className="ml-2 flex shrink-0 items-center border-l border-gray-200 pl-2 dark:border-[#343436]">
        <div
          role="tablist"
          aria-label="标签工作区"
          className="flex h-8 items-center gap-0.5 rounded-lg bg-gray-200/70 p-0.5 shadow-inner shadow-black/[0.04] dark:bg-black/25 dark:shadow-black/20"
        >
          <FocusSafeNavigationItem
            role="tab"
            data-workspace="files"
            aria-selected={activeWorkspace === 'files'}
            tabIndex={activeWorkspace === 'files' ? 0 : -1}
            title={`文件标签：${fileTabCount} 个${hasDirtyFiles ? '，包含未保存修改' : ''}`}
            onClick={() => activateWorkspace('files')}
            onKeyDown={(event) => handleWorkspaceKeyDown(event, 'files')}
            className={`relative flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-[color,background-color,box-shadow] duration-150 ${
              activeWorkspace === 'files'
                ? 'bg-white text-gray-800 shadow-sm ring-1 ring-black/[0.05] dark:bg-[#353536] dark:text-gray-100 dark:ring-white/[0.06]'
                : 'text-gray-500 hover:bg-white/55 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>文件</span>
            <span className="min-w-[1.1rem] rounded bg-gray-200/70 px-1 text-center text-[10px] tabular-nums text-gray-500 dark:bg-black/20 dark:text-gray-400">
              {fileTabCount}
            </span>
            {hasDirtyFiles ? (
              <span
                aria-hidden="true"
                className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500 ring-2 ring-gray-50 dark:ring-[#1e1e1e]"
              />
            ) : null}
          </FocusSafeNavigationItem>
          <FocusSafeNavigationItem
            role="tab"
            data-workspace="tools"
            aria-selected={activeWorkspace === 'tools'}
            tabIndex={activeWorkspace === 'tools' ? 0 : -1}
            title={`工具标签：${toolTabCount} 个`}
            onClick={() => activateWorkspace('tools')}
            onKeyDown={(event) => handleWorkspaceKeyDown(event, 'tools')}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-medium transition-[color,background-color,box-shadow] duration-150 ${
              activeWorkspace === 'tools'
                ? 'bg-brand/10 text-brand shadow-sm ring-1 ring-brand/15 dark:bg-violet-400/10 dark:text-violet-300 dark:ring-violet-300/10'
                : 'text-gray-500 hover:bg-white/55 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200'
            }`}
          >
            <Blocks className="h-3.5 w-3.5" />
            <span>工具</span>
            <span className="min-w-[1.1rem] rounded bg-gray-200/70 px-1 text-center text-[10px] tabular-nums text-gray-500 dark:bg-black/20 dark:text-gray-400">
              {toolTabCount}
            </span>
          </FocusSafeNavigationItem>
        </div>
      </div>

      {/* Center drag region */}
      <div data-tauri-drag-region className="flex-1 h-full flex items-center justify-center" />

      {/* Right toolbar icons */}
      <div className="flex items-center gap-0.5 pr-3">
        <Tooltip content="在文件中查找 (Cmd+Shift+F)">
          <FocusSafeButton
            onClick={openGlobalSearch}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
          >
            <Search className="w-3.5 h-3.5" />
          </FocusSafeButton>
        </Tooltip>
        <Tooltip content="切换主题">
          <FocusSafeButton
            onClick={handleToggleTheme}
            restoreFocus="editor"
            className="group flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100 overflow-hidden"
          >
            <span
              key={theme}
              className="flex items-center justify-center animate-theme-icon"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </span>
          </FocusSafeButton>
        </Tooltip>
        <Tooltip content="设置">
          <FocusSafeButton
            onClick={() => openSettings()}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
          >
            <Settings className="w-3.5 h-3.5" />
          </FocusSafeButton>
        </Tooltip>
      </div>
    </div>
  );
}

export default Toolbar;
