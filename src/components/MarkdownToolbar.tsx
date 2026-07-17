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
  const modeButtonClass = (active: boolean) => `flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
    active
      ? 'bg-white text-brand shadow-sm dark:bg-brand/25 dark:text-violet-100 dark:shadow-none'
      : 'text-brand hover:bg-white/70 hover:text-brand-strong dark:text-violet-300 dark:hover:bg-brand/15 dark:hover:text-violet-100'
  }`;

  return (
    <div className="flex min-h-9 shrink-0 items-center gap-0.5 border-b border-brand/20 bg-brand/5 px-2 dark:border-brand/25 dark:bg-brand/10">
      <span className="mr-1.5 rounded-sm bg-brand px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-white">
        MARKDOWN
      </span>
      <div role="group" aria-label="Markdown 侧栏视图" className="flex items-center gap-0.5 rounded-md bg-brand/10 p-0.5 dark:bg-black/20">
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
      <span className="mx-1 h-4 w-px bg-brand/25 dark:bg-brand/30" aria-hidden="true" />
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-pressed={livePreviewEnabled}
        title={title}
        onClick={onToggleLivePreview}
        className={`flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
          livePreviewEnabled
            ? 'bg-brand/15 text-brand-strong hover:bg-brand/20 dark:bg-brand/20 dark:text-violet-200 dark:hover:bg-brand/30'
            : 'text-gray-600 hover:bg-brand/10 hover:text-brand-strong dark:text-gray-300 dark:hover:bg-brand/15 dark:hover:text-violet-200'
        }`}
      >
        {livePreviewEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        <span>{livePreviewEnabled ? '实时预览：已开启' : '实时预览：已关闭'}</span>
      </FocusSafeButton>
    </div>
  );
}

export default MarkdownToolbar;
