import { Moon, PanelLeft, Search, Settings, Sun } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { formatAccel, isMac } from '../utils/shortcuts';
import type { ThemeMode } from '../theme/tokens';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';

const appIcon = new URL('../../icon-source.svg', import.meta.url).href;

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
  if (activeTab?.path && folderPath) {
    const normalizedPath = activeTab.path.replace(/\\/g, '/');
    const base = folderPath.replace(/\\/g, '/').replace(/\/$/, '');
    const relative = normalizedPath.startsWith(`${base}/`)
      ? normalizedPath.slice(base.length + 1)
      : activeTab.path;
    pathText = relative.split(/[\\/]/).join(' / ');
  }

  return (
    <div
      data-tauri-drag-region
      className="flex items-center h-11 shrink-0 bg-card border-b border-border select-none"
    >
      {/* macOS traffic-light spacer；Windows 原生标题栏下只留常规内边距 */}
      <div className={`shrink-0 h-full ${isMac ? 'w-[80px]' : 'w-3'}`} />

      {/* 品牌 + 当前路径 */}
      <div data-tauri-drag-region className="flex items-center gap-2 min-w-0">
        <img src={appIcon} alt="" draggable={false} className="w-[18px] h-[18px] rounded shrink-0" />
        <span className="text-[13px] font-semibold tracking-[-0.1px] whitespace-nowrap">BinBot Editor</span>
        {pathText && (
          <>
            <span className="mx-1 h-3.5 w-px bg-border shrink-0" aria-hidden="true" />
            <span
              className="truncate text-xs text-muted-foreground"
              title={activeTab?.path || activeTab?.name}
            >
              {pathText}
            </span>
          </>
        )}
      </div>

      {/* 弹性拖拽区 */}
      <div data-tauri-drag-region className="flex-1 h-full min-w-2" />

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
