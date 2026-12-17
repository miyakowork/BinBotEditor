import FocusSafeButton from './ui/FocusSafeButton';

interface MarkdownToolbarProps {
  sidebarMode: 'files' | 'outline';
  onSidebarModeChange: (mode: 'files' | 'outline') => void;
  livePreviewEnabled: boolean;
  onToggleLivePreview: () => void;
  content?: string;
}

function countWords(text: string): number {
  return (text.match(/[\u3400-\u9fff]|[A-Za-z0-9_]+/g) ?? []).length;
}

function MarkdownToolbar({
  sidebarMode,
  onSidebarModeChange,
  livePreviewEnabled,
  onToggleLivePreview,
  content = '',
}: MarkdownToolbarProps) {
  const title = livePreviewEnabled
    ? '实时预览：已开启（点击关闭）'
    : '实时预览：已关闭（点击开启）';
  const words = countWords(content);
  const chars = content.replace(/\s/g, '').length;
  // 纯文字分段：当前项 2px 下划线从左缘 scaleX 0→1（120ms out）。
  const textToggle = 'press-key relative h-7 rounded-none px-0 text-xs text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:font-medium after:absolute after:left-0 after:right-0 after:bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-[var(--motion-base)] after:ease-[var(--ease-out)] aria-pressed:after:scale-x-100';

  return (
    <div className="flex min-h-9 shrink-0 items-center gap-1.5 border-b border-border bg-card px-3">
      <span className="mr-1 font-mono text-[9.5px] font-medium leading-none tracking-[1.4px] text-dim">
        MARKDOWN
      </span>
      <div role="group" aria-label="Markdown 侧栏视图" className="flex items-center gap-4">
        <FocusSafeButton
          type="button"
          restoreFocus="editor"
          aria-label="文件树"
          aria-pressed={sidebarMode === 'files'}
          title="显示文件树"
          onClick={() => onSidebarModeChange('files')}
          variant="plain" size="plain"
          className={textToggle}
        >文件树</FocusSafeButton>
        <FocusSafeButton
          type="button"
          restoreFocus="editor"
          aria-label="Outline"
          aria-pressed={sidebarMode === 'outline'}
          title="显示 Outline"
          onClick={() => onSidebarModeChange('outline')}
          variant="plain" size="plain"
          className={textToggle}
        >Outline</FocusSafeButton>
      </div>
      <span className="mx-2 h-4 w-px bg-border" aria-hidden="true" />
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-pressed={livePreviewEnabled}
        title={title}
        onClick={onToggleLivePreview}
        variant="plain" size="plain"
        className={textToggle}
      >
        实时预览
      </FocusSafeButton>
      <span className="ml-auto font-mono text-[10.5px] text-dim">
        {words.toLocaleString('en-US')} 词 · {chars.toLocaleString('en-US')} 字符
      </span>
    </div>
  );
}

export default MarkdownToolbar;
