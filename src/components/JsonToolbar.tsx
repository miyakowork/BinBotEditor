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

const buttonClass = 'text-[11px] hover:bg-amber-100 hover:text-amber-900 focus-visible:ring-amber-500 dark:hover:bg-amber-400/15 dark:hover:text-amber-200';
const hoveredButtonClass = 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200';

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
      className="flex min-h-9 shrink-0 items-center gap-0.5 border-b border-amber-200/70 bg-amber-50/80 px-2 dark:border-amber-500/20 dark:bg-amber-950/20"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHoveredAction(null)}
    >
      <span className="mr-1.5 rounded-sm bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-amber-950">
        JSON
      </span>
      <FocusSafeButton
        variant="ghost" size="sm"
        restoreFocus="editor"
        data-json-action="format"
        className={actionClass('format')}
        onClick={onFormat}
        disabled={formatting}
      >
        {formatting ? '正在格式化…' : '格式化'}
      </FocusSafeButton>
      <FocusSafeButton variant="ghost" size="sm" restoreFocus="editor" data-json-action="deep-parse" className={actionClass('deep-parse')} onClick={onDeepParse}>深度解析</FocusSafeButton>
      <span className="mx-1 h-4 w-px bg-amber-300/70 dark:bg-amber-500/25" aria-hidden="true" />
      <FocusSafeButton variant="ghost" size="sm" restoreFocus="editor" data-json-action="fold-all" className={actionClass('fold-all')} onClick={onFoldAll}>折叠全部</FocusSafeButton>
      <FocusSafeButton variant="ghost" size="sm" restoreFocus="editor" data-json-action="unfold-all" className={actionClass('unfold-all')} onClick={onUnfoldAll}>展开全部</FocusSafeButton>
      <span className="mx-1 h-4 w-px bg-amber-300/70 dark:bg-amber-500/25" aria-hidden="true" />
      <FocusSafeButton variant="ghost" size="sm" restoreFocus="editor" data-json-action="escape" className={actionClass('escape')} onClick={onEscape}>转义 JSON</FocusSafeButton>
      <FocusSafeButton variant="ghost" size="sm" restoreFocus="editor" data-json-action="unescape" className={actionClass('unescape')} onClick={onUnescape}>去除转义</FocusSafeButton>
      <FocusSafeButton variant="ghost" size="sm" restoreFocus="editor" data-json-action="compact-copy" className={actionClass('compact-copy')} onClick={onCompactCopy}>压缩并复制</FocusSafeButton>
      <span
        role="status"
        aria-live="polite"
        className={`ml-auto min-w-0 truncate pl-3 text-[11px] ${
          status?.tone === 'error'
            ? 'text-red-600 dark:text-red-400'
            : 'text-emerald-700 dark:text-emerald-400'
        }`}
      >
        {status?.message ?? ''}
      </span>
    </div>
  );
}

export default JsonToolbar;
