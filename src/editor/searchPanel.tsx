import { useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { EditorState } from '@codemirror/state';
import {
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  setSearchQuery,
} from '@codemirror/search';
import type { EditorView, Panel, ViewUpdate } from '@codemirror/view';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Replace,
  ReplaceAll,
  Search,
  X,
} from 'lucide-react';
import { DesktopUI } from '../components/ui/provider';
import { Input } from '../components/ui/input';
import FocusSafeButton from '../components/ui/FocusSafeButton';
import Reveal from '../components/ui/Reveal';
import { getSearchMatchSummary } from './searchMatchSummary';

interface EditorSearchPanelProps {
  view: EditorView;
  state: EditorState;
}

// 纯文字选项开关：当前项 2px 信号绿下划线（scaleX 0→1，120ms out）。
const optionToggleClass =
  'press-key relative h-7 rounded-none px-0 text-xs text-muted-foreground hover:text-foreground aria-pressed:text-foreground aria-pressed:font-medium after:absolute after:left-0 after:right-0 after:bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-[var(--motion-base)] after:ease-[var(--ease-out)] aria-pressed:after:scale-x-100';

function EditorSearchPanel({ view, state }: EditorSearchPanelProps) {
  const [replaceExpanded, setReplaceExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const replaceRowRef = useRef<HTMLDivElement>(null);
  const query = getSearchQuery(state);
  const summary = getSearchMatchSummary(state, query);
  const visibleActive = summary.total > 0 ? Math.max(summary.active, 1) : 0;

  useEffect(() => {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, []);

  const updateQuery = (
    changes: Partial<Pick<SearchQuery, 'search' | 'replace' | 'caseSensitive' | 'regexp' | 'wholeWord'>>,
    moveToMatch = false,
  ) => {
    const current = getSearchQuery(view.state);
    const next = new SearchQuery({
      search: changes.search ?? current.search,
      replace: changes.replace ?? current.replace,
      caseSensitive: changes.caseSensitive ?? current.caseSensitive,
      regexp: changes.regexp ?? current.regexp,
      wholeWord: changes.wholeWord ?? current.wholeWord,
      literal: current.literal,
    });
    view.dispatch({ effects: setSearchQuery.of(next) });
    if (!moveToMatch || !next.search || !next.valid) return;

    // CodeMirror selects the whole search field after a successful find.
    // Keep the user's caret when typing, including edits in the middle.
    const input = searchInputRef.current;
    const start = input?.selectionStart;
    const end = input?.selectionEnd;
    findNext(view);
    if (input && start != null && end != null && input === document.activeElement) {
      input.setSelectionRange(start, end);
    }
  };

  const close = () => {
    closeSearchPanel(view);
    view.focus();
  };

  return (
    <div
      className="w-full origin-top-right overflow-hidden rounded-xl border border-input bg-card text-card-foreground shadow-[var(--floating-shadow)] animate-dialog-in"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      }}
    >
      <div className="search-query-row flex items-center gap-2 p-2 pb-1.5">
        <div className="flex min-w-0 flex-1 items-center rounded border border-input bg-transparent transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25">
          <Search className="ml-2.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            ref={searchInputRef}
            {...{ 'main-field': 'true' }}
            aria-label="在当前文件中查找"
            placeholder="在当前文件中查找"
            value={query.search}
            onChange={(event) => updateQuery({ search: event.target.value }, !(event.nativeEvent as InputEvent).isComposing)}
            onCompositionEnd={(event) => updateQuery({ search: event.currentTarget.value }, true)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
              event.preventDefault();
              (event.shiftKey ? findPrevious : findNext)(view);
            }}
            className="h-8 flex-1 rounded-none border-0 bg-transparent px-2.5 text-foreground shadow-none focus-visible:border-transparent focus-visible:ring-0"
          />
          <span
            aria-live="polite"
            className="search-count shrink-0 border-l border-border px-3 font-mono text-[11px] tabular-nums text-muted-foreground"
          >
            {visibleActive} / {summary.total}
          </span>
          <FocusSafeButton aria-label="上一个匹配" title="上一个匹配（Shift+Enter）" onClick={() => findPrevious(view)} variant="ghost" size="icon" className="size-8 rounded">
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </FocusSafeButton>
          <FocusSafeButton aria-label="下一个匹配" title="下一个匹配（Enter）" onClick={() => findNext(view)} variant="ghost" size="icon" className="size-8 rounded">
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </FocusSafeButton>
        </div>
        <FocusSafeButton aria-label="关闭查找" title="关闭查找（Esc）" onClick={close} variant="ghost" size="icon" className="size-8 rounded">
          <X className="h-4 w-4" aria-hidden="true" />
        </FocusSafeButton>
      </div>

      <div className="flex flex-wrap items-center gap-4 px-3 pb-3">
        <FocusSafeButton
          aria-pressed={query.caseSensitive}
          onClick={() => updateQuery({ caseSensitive: !query.caseSensitive }, true)}
          variant="plain"
          size="plain"
          className={optionToggleClass}
        >
          区分大小写
        </FocusSafeButton>
        <FocusSafeButton
          aria-pressed={query.wholeWord}
          onClick={() => updateQuery({ wholeWord: !query.wholeWord }, true)}
          variant="plain"
          size="plain"
          className={optionToggleClass}
        >
          全词匹配
        </FocusSafeButton>
        <FocusSafeButton
          aria-pressed={query.regexp}
          onClick={() => updateQuery({ regexp: !query.regexp }, true)}
          variant="plain"
          size="plain"
          className={optionToggleClass}
        >
          正则
        </FocusSafeButton>
      </div>

      <div className="border-t border-border">
        <FocusSafeButton
          aria-expanded={replaceExpanded}
          onClick={() => {
            if (replaceRowRef.current?.contains(document.activeElement)) searchInputRef.current?.focus();
            setReplaceExpanded((expanded) => !expanded);
          }}
          variant="plain"
          size="plain"
          className="flex h-9 w-full items-center gap-1.5 px-3.5 text-left text-xs font-medium text-muted-foreground transition-colors duration-[var(--motion-base)] hover:bg-muted hover:text-foreground focus-visible:ring-inset"
        >
          <ChevronRight className={`h-3.5 w-3.5 transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)] ${replaceExpanded ? 'rotate-90' : ''}`} aria-hidden="true" />
          替换
        </FocusSafeButton>
        <Reveal open={replaceExpanded}>
          <div ref={replaceRowRef} className="flex items-center gap-2 px-2.5 pb-2.5">
            <Input
              aria-label="替换为"
              placeholder="替换为"
              value={query.replace}
              onChange={(event) => updateQuery({ replace: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                event.preventDefault();
                replaceNext(view);
              }}
              className="flex-1"
            />
            <FocusSafeButton aria-label="替换当前匹配" title="替换当前匹配" onClick={() => replaceNext(view)} variant="ghost" size="icon" className="size-8 rounded">
              <Replace className="h-4 w-4" aria-hidden="true" />
            </FocusSafeButton>
            <FocusSafeButton aria-label="替换全部匹配" title="替换全部匹配" onClick={() => replaceAll(view)} variant="ghost" size="icon" className="size-8 rounded">
              <ReplaceAll className="h-4 w-4" aria-hidden="true" />
            </FocusSafeButton>
          </div>
        </Reveal>
      </div>
    </div>
  );
}

class BinBotSearchPanel implements Panel {
  readonly dom = document.createElement('div');
  readonly top = true;
  private readonly root: Root;

  constructor(private readonly view: EditorView) {
    this.dom.className = 'binbot-search-panel-host';
    this.root = createRoot(this.dom);
    this.render(view.state);
  }

  update(update: ViewUpdate) {
    this.render(update.state);
  }

  destroy() {
    queueMicrotask(() => this.root.unmount());
  }

  private render(state: EditorState) {
    this.root.render(<DesktopUI><EditorSearchPanel view={this.view} state={state} /></DesktopUI>);
  }
}

export function createBinBotSearchPanel(view: EditorView): Panel {
  return new BinBotSearchPanel(view);
}
