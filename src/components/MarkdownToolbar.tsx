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
  const modeButtonClass = 'gap-1.5 text-[11px] hover:bg-background/70 aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-sm';

  return (
    <div className="flex min-h-9 shrink-0 items-center gap-0.5 border-b border-primary/20 bg-primary/5 px-2">
      <span className="mr-1.5 rounded-sm bg-primary px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-primary-foreground">
        MARKDOWN
      </span>
      <div role="group" aria-label="Markdown 侧栏视图" className="flex items-center gap-0.5 rounded-md bg-accent p-0.5">
        <FocusSafeButton
          type="button"
          restoreFocus="editor"
          aria-label="文件树"
          aria-pressed={sidebarMode === 'files'}
          title="显示文件树"
          onClick={() => onSidebarModeChange('files')}
          variant="ghost" size="sm"
          className={modeButtonClass}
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
          variant="ghost" size="sm"
          className={modeButtonClass}
        >
          <ListTree className="h-3.5 w-3.5" />
          <span>Outline</span>
        </FocusSafeButton>
      </div>
      <span className="mx-1 h-4 w-px bg-primary/25" aria-hidden="true" />
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-pressed={livePreviewEnabled}
        title={title}
        onClick={onToggleLivePreview}
        variant="ghost" size="sm"
        className="gap-1.5 text-[11px] hover:bg-primary/15 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
      >
        {livePreviewEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        <span>{livePreviewEnabled ? '实时预览：已开启' : '实时预览：已关闭'}</span>
      </FocusSafeButton>
    </div>
  );
}

export default MarkdownToolbar;
