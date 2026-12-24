import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, CaseSensitive, Check, ChevronDown, ChevronRight, Copy, ClipboardList, Play, Regex, X } from 'lucide-react';
import type { SearchAddon } from '@xterm/addon-search';
import type { Terminal } from '@xterm/xterm';
import { elapsed, type CommandBlock, type installCommands } from '../terminal/commands';
import type { ThemeMode } from '../theme/tokens';
import FocusSafeButton from './ui/FocusSafeButton';
import { Dialog, DialogTitle, DialogContent, DialogDescription } from './ui/dialog';
import { Input } from './ui/input';
import Tooltip from './ui/Tooltip';

export function Action({ label, children, run, pressed, disabled, shortcut }: {
  label: string; children: ReactNode; run: () => void; pressed?: boolean; disabled?: boolean; shortcut?: string;
}) {
  return <Tooltip content={shortcut ? label + ' (' + shortcut + ')' : label}>
    <FocusSafeButton variant="ghost" size="icon" aria-label={label} disabled={disabled}
      aria-pressed={pressed} className="terminal-action" onClick={run}>{children}</FocusSafeButton>
  </Tooltip>;
}

interface SearchProps {
  terminal: Terminal;
  search: SearchAddon;
  theme: ThemeMode;
  close: () => void;
  request: number;
}

export function TerminalFind({ terminal, search, theme, close, request }: SearchProps) {
  const field = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState(() => terminal.getSelection().split(/\r?\n/)[0].slice(0, 256));
  const [regex, setRegex] = useState(false);
  const [caseSensitive, setCase] = useState(false);
  const [hits, setHits] = useState({ resultIndex: -1, resultCount: 0 });
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { field.current?.focus(); field.current?.select(); }, [request]);
  useEffect(() => {
    const subscription = search.onDidChangeResults(setHits);
    return () => {
      subscription.dispose();
      search.clearDecorations();
      terminal.clearSelection();
    };
  }, [search]);

  function find(direction: 'previous' | 'next' | 'incremental') {
    setInvalid(false);
    if (!term) {
      search.clearDecorations();
      setHits({ resultIndex: -1, resultCount: 0 });
      return;
    }
    try {
      if (regex) {
        // Avoid empty hits and nested repetitions on long, wrapped PTY lines.
        if (/\)[*+{]|\\[1-9]|\(\?[<!=]|\.\*.*\.\*/.test(term) || new RegExp(term).test('')) throw new Error();
      }
      const active = theme === 'light' ? '#0E855C' : '#3DDC84';
      const options = {
        regex, caseSensitive, incremental: direction === 'incremental',
        decorations: {
          matchBackground: theme === 'light' ? '#FDE5A7' : '#69512A',
          matchOverviewRuler: '#C48A34', activeMatchBorder: active,
          activeMatchBackground: theme === 'light' ? '#A5EACD' : '#17583F',
          activeMatchColorOverviewRuler: active,
        },
      };
      const found = direction === 'previous' ? search.findPrevious(term, options) : search.findNext(term, options);
      if (!found) setHits({ resultIndex: -1, resultCount: 0 });
    } catch {
      search.clearDecorations();
      setInvalid(true);
    }
  }
  useEffect(() => {
    // The addon caches by term. Toggling regex or case must also recount hits.
    search.clearDecorations();
    if (!term) terminal.clearSelection();
    const timer = window.setTimeout(() => find('incremental'), 80);
    return () => clearTimeout(timer);
  }, [term, regex, caseSensitive, theme]);
  return (
    <div className="terminal-float terminal-find" role="search" aria-label="终端查找"
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'Enter' && e.target === field.current) {
          e.preventDefault();
          find(e.shiftKey ? 'previous' : 'next');
        }
      }}>
      <Input ref={field} aria-label="查找当前终端" placeholder="查找当前终端" value={term}
        className="h-7 flex-1 px-2 text-xs" maxLength={256} onChange={e => setTerm(e.target.value)} />
      <span aria-live="polite" className="shrink-0 px-1 text-[11px] tabular-nums text-muted-foreground">
        {invalid ? '表达式不可用' : (hits.resultIndex + 1) + '/' + (hits.resultCount >= 1000 ? '1000+' : hits.resultCount)}
      </span>
      <Action label="区分大小写" pressed={caseSensitive} run={() => setCase(!caseSensitive)}><CaseSensitive /></Action>
      <Action label="正则表达式" pressed={regex} run={() => setRegex(!regex)}><Regex /></Action>
      <Action label="上一个匹配" run={() => find('previous')}><ArrowUp /></Action>
      <Action label="下一个匹配" run={() => find('next')}><ArrowDown /></Action>
      <Action label="关闭查找" run={close}><X /></Action>
    </div>
  );
}

type JournalProps = {
  terminal: Terminal;
  commands: ReturnType<typeof installCommands>;
  blocks: CommandBlock[];
  close: () => void;
  notice: (text: string, error?: boolean) => void;
};

export function TerminalJournal({ terminal, commands, blocks, close, notice }: JournalProps) {
  const journal = useRef<HTMLElement>(null);
  useEffect(() => { journal.current?.focus({ preventScroll: true }); }, []);
  const [repeat, setRepeat] = useState<CommandBlock>();
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set(blocks[0] ? [blocks[0].id] : []));
  const [copied, setCopied] = useState('');
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(''), 1400);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch { notice('复制失败，请选中文本后手动复制', true); }
  }
  function rerun(block: CommandBlock) {
    setRepeat(undefined);
    // OSC is not proof of provenance. Repeat only the single visible command
    // that was just reviewed, with no hidden control characters or linebreaks.
    if (!commands.atEmptyPrompt() || terminal.options.disableStdin) {
      notice('请等待命令完成，并清空当前输入后重试', true);
      return;
    }
    terminal.paste(block.command);
    terminal.input('\r', true);
    close();
  }

  const available = blocks.filter(b => !b.input.marker.isDisposed);
  return (
    <aside ref={journal} className="terminal-float terminal-journal outline-none" tabIndex={-1} aria-label="命令区块"
      onKeyDown={e => { if (!repeat && e.key === 'Escape') { e.preventDefault(); close(); } }}>
      <div className="flex items-center gap-2 border-b border-border py-1 pl-3 pr-1">
        <strong className="text-xs font-medium">命令区块</strong>
        <span className="flex-1 text-[11px] text-muted-foreground">当前会话 · {available.length}</span>
        <Action label="关闭命令区块" run={close}><X /></Action>
      </div>
      <div className="min-h-0 overflow-auto">
        {!available.length && <p className="p-5 text-center text-xs text-muted-foreground">命令执行完成后会在这里显示，最多保留最近 100 条。</p>}
        {available.map(block => {
          const open = expanded.has(block.id);
          const safe = block.command.length <= 8192 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(block.command);
          return <article key={block.id} className="group border-b border-border px-2 py-1 last:border-0">
            <div className="flex items-center gap-1">
              <FocusSafeButton variant="plain" size="plain" aria-expanded={open} title={block.command}
                className="flex h-7 min-w-0 flex-1 items-center gap-1 text-left text-xs hover:text-primary"
                onClick={() => {
                  const next = new Set(expanded);
                  if (open) next.delete(block.id); else next.add(block.id);
                  setExpanded(next);
                }}>
                {open ? <ChevronDown size={14} className="shrink-0" /> : <ChevronRight size={14} className="shrink-0" />}
                <code className="truncate">{block.command}</code>
              </FocusSafeButton>
              <span className={'text-[11px] ' + (block.code ? 'text-destructive' : 'text-primary')}>
                {block.code ? 'Exit ' + block.code : '✓'} · {elapsed(block.ms)}
              </span>
            </div>
            <div className="flex items-center pl-[18px]">
              <FocusSafeButton variant="plain" size="plain" className="min-w-0 flex-1 truncate text-left text-[11px] text-muted-foreground hover:text-foreground"
                title="定位到终端原文" onClick={() => { terminal.scrollToLine(block.input.marker.line); close(); }}>
                {block.cwd || '定位到原文'}
              </FocusSafeButton>
              <Action label="复制命令" run={() => void copy(block.command, 'c' + block.id)}>
                {copied === 'c' + block.id ? <Check className="terminal-pop text-primary" /> : <Copy />}
              </Action>
              <Action label="复制输出" run={() => void copy(commands.read(block), 'o' + block.id)}>
                {copied === 'o' + block.id ? <Check className="terminal-pop text-primary" /> : <ClipboardList />}
              </Action>
              <Action label="重新执行" disabled={!safe || terminal.options.disableStdin} run={() => setRepeat(block)}><Play /></Action>
            </div>
            {open && <pre className="terminal-output">{commands.read(block) || '无输出'}</pre>}
          </article>;
        })}
      </div>
      {repeat && <Dialog open onOpenChange={open => { if (!open) setRepeat(undefined); }}>
        <DialogContent data-terminal-dialog="" initialFocus={cancel} className="w-[440px] p-5">
          <DialogTitle className="font-semibold">在当前目录重新执行？</DialogTitle>
          <DialogDescription className="mt-2 text-xs text-muted-foreground">请核对从终端显示内容中提取的命令。</DialogDescription>
          <pre className="terminal-output my-4">{repeat.command}</pre>
          <div className="flex justify-end gap-2">
            <FocusSafeButton ref={cancel} variant="ghost" size="default" onClick={() => setRepeat(undefined)}>取消</FocusSafeButton>
            <FocusSafeButton variant="default" size="default" onClick={() => rerun(repeat)}>确认执行</FocusSafeButton>
          </div>
        </DialogContent>
      </Dialog>}
    </aside>
  );
}
