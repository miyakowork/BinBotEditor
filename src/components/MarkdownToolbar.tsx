import { Eye, EyeOff } from 'lucide-react';
import FocusSafeButton from './ui/FocusSafeButton';

interface MarkdownToolbarProps {
  livePreviewEnabled: boolean;
  onToggleLivePreview: () => void;
}

function MarkdownToolbar({
  livePreviewEnabled,
  onToggleLivePreview,
}: MarkdownToolbarProps) {
  const title = livePreviewEnabled
    ? '实时预览：已开启（点击关闭）'
    : '实时预览：已关闭（点击开启）';

  return (
    <div className="flex min-h-9 shrink-0 items-center gap-0.5 border-b border-sky-200/70 bg-sky-50/80 px-2 dark:border-sky-500/20 dark:bg-sky-950/20">
      <span className="mr-1.5 rounded-sm bg-sky-500 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-sky-950">
        MARKDOWN
      </span>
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
