import { Sun, Moon, Settings, PanelLeft, FolderOpen, Search, Plus } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { toggleThemeAnimated } from '../utils/theme';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';

interface ToolbarProps {
  onOpenFolder?: () => void;
  onNewFile?: () => void;
  onToggleSidebar?: () => void;
}

function Toolbar({ onOpenFolder, onNewFile, onToggleSidebar }: ToolbarProps) {
  const theme = useEditorStore((s) => s.theme);
  const hasTabs = useEditorStore((s) => s.tabs.length > 0);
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
      className="flex items-center h-11 shrink-0 bg-sidebar border-b border-border select-none transition-colors duration-200"
    >
      {/* macOS traffic-light spacer */}
      <div className="shrink-0 w-[80px] h-full" />

      {/* Left toolbar icons */}
      <div className="flex items-center gap-0.5">
        <Tooltip content="切换侧边栏">
          <FocusSafeButton
            aria-label="切换侧边栏"
            onClick={handleToggleSidebar}
            restoreFocus="editor"
            variant="ghost" size="icon"
          >
            <PanelLeft className="w-4 h-4" />
          </FocusSafeButton>
        </Tooltip>
        {onOpenFolder && (
          <Tooltip content="打开文件夹">
            <FocusSafeButton
              aria-label="打开文件夹"
              onClick={onOpenFolder}
              variant="ghost" size="icon"
            >
              <FolderOpen className="w-4 h-4" />
            </FocusSafeButton>
          </Tooltip>
        )}
        {/* 没有打开任何文件时，新建文件按钮跟在“打开文件夹”后面 */}
        {onNewFile && !hasTabs && (
          <Tooltip content="新建文件">
            <FocusSafeButton
              aria-label="新建文件"
              onClick={onNewFile}
              variant="ghost" size="icon"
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
            aria-label="在文件中查找"
            onClick={openGlobalSearch}
            variant="ghost" size="icon"
          >
            <Search className="w-3.5 h-3.5" />
          </FocusSafeButton>
        </Tooltip>
        <Tooltip content="切换主题">
          <FocusSafeButton
            aria-label="切换主题"
            onClick={handleToggleTheme}
            restoreFocus="editor"
            variant="ghost" size="icon"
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
            aria-label="设置"
            onClick={() => openSettings()}
            variant="ghost" size="icon"
          >
            <Settings className="w-3.5 h-3.5" />
          </FocusSafeButton>
        </Tooltip>
      </div>
    </div>
  );
}

export default Toolbar;
