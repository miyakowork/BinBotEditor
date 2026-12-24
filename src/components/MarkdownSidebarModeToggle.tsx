import FocusSafeButton from './ui/FocusSafeButton';
import { useSelectionLine } from '../hooks/useSelectionLine';

interface MarkdownSidebarModeToggleProps {
  mode: 'files' | 'outline';
  onModeChange: (mode: 'files' | 'outline') => void;
}

/** 侧边栏顶部的 Markdown 视图分段：纯文字 + 当前项 2px 下划线。 */
function MarkdownSidebarModeToggle({ mode, onModeChange }: MarkdownSidebarModeToggleProps) {
  const activeLine = useSelectionLine(mode);
  const textToggle = 'relative h-7 rounded-none px-0 text-xs text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:font-medium';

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
      >
        文件树
        <span ref={mode === 'files' ? activeLine : undefined} aria-hidden="true" className="selection-line bottom-0.5 bg-primary" />
      </FocusSafeButton>
      <FocusSafeButton
        type="button"
        restoreFocus="editor"
        aria-label="Outline"
        aria-pressed={mode === 'outline'}
        title="显示 Outline"
        onClick={() => onModeChange('outline')}
        variant="plain" size="plain"
        className={textToggle}
      >
        Outline
        <span ref={mode === 'outline' ? activeLine : undefined} aria-hidden="true" className="selection-line bottom-0.5 bg-primary" />
      </FocusSafeButton>
    </div>
  );
}

export default MarkdownSidebarModeToggle;
