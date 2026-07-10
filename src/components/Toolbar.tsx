import { Sun, Moon, Settings, PanelLeft, FolderOpen, FileSearch, Plus } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { toggleThemeAnimated } from '../utils/theme';
import Tooltip from './ui/Tooltip';

interface ToolbarProps {
  onOpenFolder?: () => void;
  onNewFile?: () => void;
  onToggleSidebar?: () => void;
}

function Toolbar({ onOpenFolder, onNewFile, onToggleSidebar }: ToolbarProps) {
  const theme = useEditorStore((s) => s.theme);
  const folderPath = useEditorStore((s) => s.folderPath);
  const tabs = useEditorStore((s) => s.tabs);
  const openSettings = useSettingsStore((s) => s.openSettings);
  const openGlobalSearch = useEditorStore((s) => s.openGlobalSearch);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const handleToggleSidebar = onToggleSidebar ?? toggleSidebar;

  // 从按钮中心发起圆形扩散的主题切换动效。
  const handleToggleTheme = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    toggleThemeAnimated({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  const folderName = folderPath
    ? folderPath.split('/').filter(Boolean).pop() || 'Editor'
    : 'BinBot Editor';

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
          <button
            onClick={handleToggleSidebar}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </Tooltip>
        {onOpenFolder && (
          <Tooltip content="打开文件夹">
            <button
              onClick={onOpenFolder}
              className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
            >
              <FolderOpen className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
        {/* 没有打开任何文件时，新建文件按钮跟在“打开文件夹”后面 */}
        {onNewFile && tabs.length === 0 && (
          <Tooltip content="新建文件">
            <button
              onClick={onNewFile}
              className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
            >
              <Plus className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
      </div>

      {/* Center title (drag region) */}
      <div data-tauri-drag-region className="flex-1 h-full flex items-center justify-center">
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400 pointer-events-none">
          {folderName}
        </span>
      </div>

      {/* Right toolbar icons */}
      <div className="flex items-center gap-0.5 pr-3">
        <Tooltip content="在文件中查找 (Cmd+Shift+F)">
          <button
            onClick={openGlobalSearch}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
          >
            <FileSearch className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
        <Tooltip content="切换主题">
          <button
            onClick={handleToggleTheme}
            className="group flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100 overflow-hidden"
          >
            <span
              key={theme}
              className="flex items-center justify-center animate-theme-icon"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </span>
          </button>
        </Tooltip>
        <Tooltip content="设置">
          <button
            onClick={openSettings}
            className="flex items-center justify-center w-7 h-7 rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#333] transition-colors duration-100"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

export default Toolbar;
