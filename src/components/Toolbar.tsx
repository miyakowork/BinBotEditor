import { Moon, PanelLeft, Search, Settings, Sun } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { formatAccel, isMac } from '../utils/shortcuts';
import { relativeToFolder } from '../utils/filePath';
import type { ThemeMode } from '../theme/tokens';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';

interface ToolbarProps {
  onOpenSearch: () => void;
  onToggleSidebar: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

function Toolbar({ onOpenSearch, onToggleSidebar, theme, onToggleTheme }: ToolbarProps) {
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const folderPath = useEditorStore((s) => s.folderPath);
  const openSettings = useSettingsStore((s) => s.openSettings);

  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  let pathText = activeTab?.name ?? '';
  if (activeTab?.kind === 'terminal') pathText = '';
  if (activeTab?.path && folderPath) {
    const relative = relativeToFolder(activeTab.path, folderPath) ?? activeTab.path;
    pathText = relative.split(/[\\/]/).join(' / ');
  }

  return (
    <div
      data-tauri-drag-region
      className="flex items-center h-11 shrink-0 bg-card border-b border-border select-none"
    >
      {/* macOS traffic-light spacer；Windows 原生标题栏下只留常规内边距 */}
      <div className={`shrink-0 h-full ${isMac ? 'w-[80px]' : 'w-3'}`} />

      {/* 当前路径（不显示应用图标与软件名称） */}
      {pathText && (
        <div data-tauri-drag-region className="flex items-center min-w-0">
          <span
            className="truncate text-xs text-muted-foreground"
            title={activeTab?.path || activeTab?.name}
          >
            {pathText}
          </span>
        </div>
      )}

      <div id="terminal-tools" className={activeTab?.kind === 'terminal' ? 'flex flex-1 min-w-0 items-center' : 'hidden'} />
      {/* 弹性拖拽区 */}
      {activeTab?.kind === 'terminal'
        ? <div data-tauri-drag-region className="h-full w-2" />
        : <div data-tauri-drag-region className="flex-1 h-full min-w-2" />}

      {/* 命令槽 → 命令面板 ⌘K */}
      <Tooltip content={`搜索文件或命令 (${formatAccel('CmdOrCtrl+K')})`}>
        <FocusSafeButton
          aria-label="在文件中查找"
          onClick={onOpenSearch}
          restoreFocus="editor"
          variant="plain"
          className="press-key flex h-[26px] w-[220px] shrink items-center gap-2 rounded border border-input px-2 text-xs text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="flex-1 text-left">搜索</span>
          <kbd className="rounded-[3px] border border-input px-1 font-mono text-[9px] leading-4 text-muted-foreground">{formatAccel('CmdOrCtrl+K')}</kbd>
        </FocusSafeButton>
      </Tooltip>

      <div className="w-2 h-full shrink-0" />

      <Tooltip content="切换侧边栏">
        <FocusSafeButton
          aria-label="切换侧边栏"
          onClick={onToggleSidebar}
          restoreFocus="editor"
          variant="ghost" size="icon"
        >
          <PanelLeft className="w-4 h-4" />
        </FocusSafeButton>
      </Tooltip>
      <Tooltip content={theme === 'dark' ? '切换亮色模式' : '切换暗色模式'}>
        <FocusSafeButton
          aria-label={theme === 'dark' ? '切换亮色模式' : '切换暗色模式'}
          onClick={onToggleTheme}
          variant="ghost" size="icon"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </FocusSafeButton>
      </Tooltip>
      <Tooltip content="设置">
        <FocusSafeButton
          aria-label="设置"
          onClick={() => openSettings()}
          variant="ghost" size="icon"
        >
          <Settings className="w-4 h-4" />
        </FocusSafeButton>
      </Tooltip>
      <span className="w-2 shrink-0" />
    </div>
  );
}

export default Toolbar;
