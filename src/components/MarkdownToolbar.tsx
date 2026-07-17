import { Eye, EyeOff, Files, ListTree } from 'lucide-react';
import FocusSafeButton from './ui/FocusSafeButton';

interface MarkdownToolbarProps {
  sidebarMode: 'files' | 'outline';
  onSidebarModeChange: (mode: 'files' | 'outline') => void;
  livePreviewEnabled: boolean;
  onToggleLivePreview: () => void;
}

function MarkdownToolbar({
  sidebarMode,
  onSidebarModeChange,
  livePreviewEnabled,
  onToggleLivePreview,
}: MarkdownToolbarProps) {
  const title = livePreviewEnabled
    ? '实时预览：已开启（点击关闭）'
    : '实时预览：已关闭（点击开启）';
  const modeButtonClass = (active: boolean) => `flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
    active
      ? 'bg-white text-sky-900 shadow-sm dark:bg-sky-400/20 dark:text-sky-100 dark:shadow-none'
      : 'text-sky-700 hover:bg-white/70 hover:text-sky-950 dark:text-sky-300 dark:hover:bg-sky-400/15 dark:hover:text-sky-100'
  }`;

  return (
    <div className="flex min-h-9 shrink-0 items-center gap-0.5 border-b border-sky-200/70 bg-sky-50/80 px-2 dark:border-sky-500/20 dark:bg-sky-950/20">
      <span className="mr-1.5 rounded-sm bg-sky-500 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-sky-950">
        MARKDOWN
      </span>
      <div role="group" aria-label="Markdown 侧栏视图" className="flex items-center gap-0.5 rounded-md bg-sky-100/80 p-0.5 dark:bg-sky-950/50">
        <FocusSafeButton
          type="button"
          restoreFocus="editor"
          aria-label="文件树"
          aria-pressed={sidebarMode === 'files'}
          title="显示文件树"
          onClick={() => onSidebarModeChange('files')}
          className={modeButtonClass(sidebarMode === 'files')}
        >
          <Files className="h-3.5 w-3.5" />
          <span>文件树</span>
        </FocusSafeButton>
        <FocusSafeButton
          type="button"
          restoreFocus="editor"
          aria-label="Outline"
          aria-pressed={sidebarMode === 'outline'}
          title="显示 Outline"
          onClick={() => onSidebarModeChange('outline')}
          className={modeButtonClass(sidebarMode === 'outline')}
        >
          <ListTree className="h-3.5 w-3.5" />
          <span>Outline</span>
        </FocusSafeButton>
      </div>
      <span className="mx-1 h-4 w-px bg-sky-300/70 dark:bg-sky-500/25" aria-hidden="true" />
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-pressed={livePreviewEnabled}
        title={title}
        onClick={onToggleLivePreview}
        className={`flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
          livePreviewEnabled
            ? 'bg-sky-100 text-sky-900 hover:bg-sky-200 dark:bg-sky-400/15 dark:text-sky-200 dark:hover:bg-sky-400/25'
            : 'text-gray-600 hover:bg-sky-100 hover:text-sky-900 dark:text-gray-300 dark:hover:bg-sky-400/15 dark:hover:text-sky-200'
        }`}
      >
        {livePreviewEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        <span>{livePreviewEnabled ? '实时预览：已开启' : '实时预览：已关闭'}</span>
      </FocusSafeButton>
    </div>
  );
}

export default MarkdownToolbar;
