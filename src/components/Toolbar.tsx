import { Sun, Moon, Settings, PanelLeft, FolderOpen, Search, Plus, Blocks } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { toggleThemeAnimated } from '../utils/theme';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';

interface ToolbarProps {
  onOpenFolder?: () => void;
  onOpenTools?: () => void;
  onNewFile?: () => void;
  onToggleSidebar?: () => void;
}

function Toolbar({ onOpenFolder, onOpenTools, onNewFile, onToggleSidebar }: ToolbarProps) {
  const theme = useEditorStore((s) => s.theme);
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
