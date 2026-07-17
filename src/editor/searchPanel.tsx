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
import FocusSafeButton from '../components/ui/FocusSafeButton';
import { getSearchMatchSummary } from './searchMatchSummary';

interface EditorSearchPanelProps {
  view: EditorView;
  state: EditorState;
}

const iconButtonClass = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100';

function EditorSearchPanel({ view, state }: EditorSearchPanelProps) {
  const [replaceExpanded, setReplaceExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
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
    if (moveToMatch && next.search && next.valid) findNext(view);
  };

  const close = () => {
    closeSearchPanel(view);
    view.focus();
  };

  const toggleClass = (active: boolean) => `rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
    active
      ? 'bg-brand/10 text-brand dark:bg-brand/20 dark:text-violet-200'
      : 'text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-100'
  }`;

  return (
    <div
      className="w-[min(640px,calc(100vw-64px))] overflow-hidden rounded-xl border border-gray-200/90 bg-white/95 text-gray-800 shadow-[0_12px_36px_rgba(15,23,42,0.16)] backdrop-blur-xl dark:border-white/10 dark:bg-[#252526]/95 dark:text-gray-100 dark:shadow-[0_18px_44px_rgba(0,0,0,0.42)]"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      }}
    >
      <div className="flex items-center gap-2 p-3 pb-2">
        <div className="flex min-w-0 flex-1 items-center rounded-lg border border-gray-300 bg-white transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 dark:border-[#4b4b4b] dark:bg-[#1e1e1e]">
          <Search className="ml-3 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <input
            ref={searchInputRef}
            {...{ 'main-field': 'true' }}
            aria-label="在当前文件中查找"
            placeholder="在当前文件中查找"
            value={query.search}
            onChange={(event) => updateQuery({ search: event.target.value }, true)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              (event.shiftKey ? findPrevious : findNext)(view);
            }}
            className="h-9 min-w-0 flex-1 bg-transparent px-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100"
          />
          <span
            aria-live="polite"
            className="shrink-0 border-l border-gray-200 px-3 text-xs tabular-nums text-gray-500 dark:border-[#3c3c3c] dark:text-gray-400"
          >
            {visibleActive} / {summary.total}
          </span>
          <FocusSafeButton aria-label="上一个匹配" title="上一个匹配（Shift+Enter）" onClick={() => findPrevious(view)} className={`${iconButtonClass} rounded-l-none`}>
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </FocusSafeButton>
          <FocusSafeButton aria-label="下一个匹配" title="下一个匹配（Enter）" onClick={() => findNext(view)} className={`${iconButtonClass} rounded-l-none`}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </FocusSafeButton>
        </div>
        <FocusSafeButton aria-label="关闭查找" title="关闭查找（Esc）" onClick={close} className={iconButtonClass}>
          <X className="h-4 w-4" aria-hidden="true" />
        </FocusSafeButton>
      </div>

      <div className="flex flex-wrap items-center gap-1 px-3 pb-3">
        <FocusSafeButton
          aria-pressed={query.caseSensitive}
          onClick={() => updateQuery({ caseSensitive: !query.caseSensitive }, true)}
          className={toggleClass(query.caseSensitive)}
        >
          区分大小写
        </FocusSafeButton>
        <FocusSafeButton
          aria-pressed={query.wholeWord}
          onClick={() => updateQuery({ wholeWord: !query.wholeWord }, true)}
          className={toggleClass(query.wholeWord)}
        >
          全词匹配
        </FocusSafeButton>
        <FocusSafeButton
          aria-pressed={query.regexp}
          onClick={() => updateQuery({ regexp: !query.regexp }, true)}
          className={toggleClass(query.regexp)}
        >
          正则
        </FocusSafeButton>
      </div>

      <div className="border-t border-gray-200 dark:border-[#3c3c3c]">
        <FocusSafeButton
          aria-expanded={replaceExpanded}
          onClick={() => setReplaceExpanded((expanded) => !expanded)}
          className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/30 dark:text-gray-300 dark:hover:bg-white/5"
        >
          {replaceExpanded
            ? <ChevronDown className="h-4 w-4" aria-hidden="true" />
            : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
          替换
        </FocusSafeButton>
        {replaceExpanded ? (
          <div className="flex items-center gap-2 px-3 pb-3">
            <input
              aria-label="替换为"
              placeholder="替换为"
              value={query.replace}
              onChange={(event) => updateQuery({ replace: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                replaceNext(view);
              }}
              className="h-9 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 dark:border-[#4b4b4b] dark:bg-[#1e1e1e] dark:text-gray-100"
            />
            <FocusSafeButton aria-label="替换当前匹配" title="替换当前匹配" onClick={() => replaceNext(view)} className={iconButtonClass}>
              <Replace className="h-4 w-4" aria-hidden="true" />
            </FocusSafeButton>
            <FocusSafeButton aria-label="替换全部匹配" title="替换全部匹配" onClick={() => replaceAll(view)} className={iconButtonClass}>
              <ReplaceAll className="h-4 w-4" aria-hidden="true" />
            </FocusSafeButton>
          </div>
        ) : null}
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
    this.root.render(<EditorSearchPanel view={this.view} state={state} />);
  }
}

export function createBinBotSearchPanel(view: EditorView): Panel {
  return new BinBotSearchPanel(view);
}
