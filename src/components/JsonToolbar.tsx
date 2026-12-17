import { useState, type PointerEvent } from 'react';
import FocusSafeButton from './ui/FocusSafeButton';

export type JsonToolStatus = {
  tone: 'success' | 'error';
  message: string;
} | null;

interface JsonToolbarProps {
  status: JsonToolStatus;
  formatting: boolean;
  onFormat: () => void;
  onDeepParse: () => void;
  onFoldAll: () => void;
  onUnfoldAll: () => void;
  onEscape: () => void;
  onUnescape: () => void;
  onCompactCopy: () => void;
}

const buttonClass = 'press-key h-7 rounded px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/60';
const hoveredButtonClass = 'bg-secondary text-foreground';

function JsonToolbar({
  status,
  formatting,
  onFormat,
  onDeepParse,
  onFoldAll,
  onUnfoldAll,
  onEscape,
  onUnescape,
  onCompactCopy,
}: JsonToolbarProps) {
  const [hoveredAction, setHoveredAction] = useState<string | null>(null);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>('[data-json-action]')
      : null;
    setHoveredAction(target?.dataset.jsonAction ?? null);
  };

  const actionClass = (action: string) => (
    `${buttonClass} ${hoveredAction === action ? hoveredButtonClass : ''}`
  );

  return (
    <div
      className="flex min-h-9 shrink-0 items-center gap-1 border-b border-border bg-card px-3"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHoveredAction(null)}
    >
      <span className="mr-1 font-mono text-[9.5px] font-medium leading-none tracking-[1.4px] text-dim">
        JSON
      </span>
      <FocusSafeButton
        variant="plain" size="plain"
        restoreFocus="editor"
        data-json-action="format"
        className={actionClass('format')}
        onClick={onFormat}
        disabled={formatting}
      >
        {formatting ? '正在格式化…' : '格式化'}
      </FocusSafeButton>
      <FocusSafeButton variant="plain" size="plain" restoreFocus="editor" data-json-action="deep-parse" className={actionClass('deep-parse')} onClick={onDeepParse}>深度解析</FocusSafeButton>
      <span className="mx-1.5 h-4 w-px bg-border" aria-hidden="true" />
      <FocusSafeButton variant="plain" size="plain" restoreFocus="editor" data-json-action="fold-all" className={actionClass('fold-all')} onClick={onFoldAll}>折叠全部</FocusSafeButton>
      <FocusSafeButton variant="plain" size="plain" restoreFocus="editor" data-json-action="unfold-all" className={actionClass('unfold-all')} onClick={onUnfoldAll}>展开全部</FocusSafeButton>
      <span className="mx-1.5 h-4 w-px bg-border" aria-hidden="true" />
      <FocusSafeButton variant="plain" size="plain" restoreFocus="editor" data-json-action="escape" className={actionClass('escape')} onClick={onEscape}>转义 JSON</FocusSafeButton>
      <FocusSafeButton variant="plain" size="plain" restoreFocus="editor" data-json-action="unescape" className={actionClass('unescape')} onClick={onUnescape}>去除转义</FocusSafeButton>
      <FocusSafeButton variant="plain" size="plain" restoreFocus="editor" data-json-action="compact-copy" className={actionClass('compact-copy')} onClick={onCompactCopy}>压缩并复制</FocusSafeButton>
      <span
        role="status"
        aria-live="polite"
        className={`ml-auto min-w-0 truncate pl-3 font-mono text-[10.5px] ${
          status?.tone === 'error'
            ? 'text-destructive'
            : 'text-foreground'
        }`}
      >
        {status?.message ?? ''}
      </span>
    </div>
  );
}

export default JsonToolbar;
