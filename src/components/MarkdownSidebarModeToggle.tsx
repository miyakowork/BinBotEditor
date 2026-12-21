import FocusSafeButton from './ui/FocusSafeButton';

interface MarkdownSidebarModeToggleProps {
  mode: 'files' | 'outline';
  onModeChange: (mode: 'files' | 'outline') => void;
}

/** 侧边栏顶部的 Markdown 视图分段：纯文字 + 当前项 2px 下划线。 */
function MarkdownSidebarModeToggle({ mode, onModeChange }: MarkdownSidebarModeToggleProps) {
  const textToggle = 'press-key relative h-7 rounded-none px-0 text-xs text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:font-medium after:absolute after:left-0 after:right-0 after:bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-[var(--motion-base)] after:ease-[var(--ease-out)] aria-pressed:after:scale-x-100';

  return (
    <div
      role="group"
      aria-label="Markdown 侧栏视图"
      className="flex h-9 shrink-0 items-center gap-4 border-b border-border px-4"
    >
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-label="文件树"
        aria-pressed={mode === 'files'}
        title="显示文件树"
        onClick={() => onModeChange('files')}
        variant="plain" size="plain"
        className={textToggle}
      >文件树</FocusSafeButton>
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-label="Outline"
        aria-pressed={mode === 'outline'}
        title="显示 Outline"
        onClick={() => onModeChange('outline')}
        variant="plain" size="plain"
        className={textToggle}
      >Outline</FocusSafeButton>
    </div>
  );
}

export default MarkdownSidebarModeToggle;
