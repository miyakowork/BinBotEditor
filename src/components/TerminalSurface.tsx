import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { ArrowDown, Check, Columns2, Eraser, GitBranch, ListTree, RotateCcw, Rows2, Search, SlidersHorizontal, X } from 'lucide-react';
import '@xterm/xterm/css/xterm.css';
import { useSettingsStore } from '../store/settingsStore';
import { useEditorStore } from '../store/editorStore';
import { useTerminalPreferences } from '../terminal/appearance';
import { elapsed, type CommandBlock, type CommandInfo } from '../terminal/commands';
import type { Target } from '../terminal/links';
import type { TerminalState } from '../terminal/session';
import { openView, type TerminalView } from '../terminal/view';
import type { ThemeMode } from '../theme/tokens';
import { createAsyncListenerRegistry } from '../utils/asyncListenerRegistry';
import { openFile } from '../utils/fileOps';
import { registerEditorFocusFallback } from '../utils/focusCoordinator';
import { visitSearchResult } from '../utils/globalSearch';
import { formatAccel, isMac } from '../utils/shortcuts';
import type { TerminalStatus } from '../utils/workspaceTabs';
import type { SplitDirection } from './TerminalPane';
import { Action, TerminalFind, TerminalJournal } from './TerminalPanels';
import FocusSafeButton from './ui/FocusSafeButton';
import Reveal from './ui/Reveal';

interface Props {
  tabId: string;
  visible: boolean;
  current: boolean;
  directory: string | null;
  direction?: SplitDirection;
  theme: ThemeMode;
  onSplit: (direction: SplitDirection, directory: string | null) => void;
  onClose: () => void;
  onSettings: () => void;
  onStateChange: (state: TerminalStatus) => void;
  onFocusChange: (focused: boolean) => void;
  onDirectoryChange: (path: string) => void;
}

export default function TerminalSurface(props: Props) {
  const { tabId, visible, current, theme, directory, direction } = props;
  const host = useRef<HTMLDivElement>(null);
  const [generation, setGeneration] = useState(0);
  const [view, setView] = useState<TerminalView>();
  const [state, setState] = useState<TerminalState>();
  const [shellName, setShellName] = useState<string>();
  useEffect(() => {
    if (current) useEditorStore.getState().setTerminalShell(tabId, shellName ?? '终端');
  }, [current, shellName, tabId]);
  const [panel, setPanel] = useState<'find' | 'blocks'>();
  const [request, setRequest] = useState(0);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const [size, setSize] = useState({ cols: 0, rows: 0 });
  const [scrolled, setScrolled] = useState(false);
  const [info, setInfo] = useState<CommandInfo>({ cwd: directory ?? '', branch: '', running: false });
  const [blocks, setBlocks] = useState<CommandBlock[]>([]);
  const [dismissedSuccess, dismissSuccess] = useState<CommandInfo['result']>();
  useEffect(() => {
    const result = info.result;
    if (result?.code !== 0) return;
    const timer = setTimeout(() => dismissSuccess(result), 3000);
    return () => clearTimeout(timer);
  }, [info.result]);
  const preferences = useTerminalPreferences();
  const fontSize = useSettingsStore(s => s.settings.fontSize);
  const fontFamily = useSettingsStore(s => s.settings.fontFamily);
  const shortcut = useSettingsStore(s => s.settings.shortcuts['terminal-find']);
  const options = { preferences, fontSize, fontFamily, mode: theme };
  const latest = useRef({ props, options, panel });
  latest.current = { props, options, panel };
  const layout = useRef<(focus?: boolean) => void>();

  function notify(text: string, error = false) { setNotice({ text, error }); }
  function find() {
    setRequest(n => n + 1);
    setPanel('find');
  }
  function closePanel() {
    setPanel(undefined);
    layout.current?.(true);
  }
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), notice.error ? 4500 : 1600);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const container = host.current!;
    let instance: TerminalView | undefined;
    let disposed = false;
    let failed = false;
    let frame = 0;
    let needsFocus = false;
    let jump = 0;
    const valid = () => !disposed && latest.current.props.current && useEditorStore.getState().activeTabId === tabId;
    async function openLink(target: Target) {
      const token = ++jump;
      const stillCurrent = () => valid() && token === jump && !document.querySelector('[data-slot="dialog-content"]');
      try {
        if ('url' in target) {
          await invoke('terminal_open_url', { url: target.url });
          return;
        }
        const path = await invoke<string>('terminal_file_path', { path: target.path });
        if (!stillCurrent()) return;
        await visitSearchResult({
          file_path: path, file_name: '', line_content: '', line_number: target.line, column_number: target.column,
        }, openFile, stillCurrent);
      } catch (err) {
        if (stillCurrent()) notify(typeof err === 'string' ? err : '无法打开链接', true);
      }
    }
    function report(next: TerminalState) {
      if (disposed) return;
      setState(next);
      latest.current.props.onStateChange(next.status);
    }
    function render(focus = false) {
      if (disposed || failed || !latest.current.props.visible) return;
      needsFocus ||= focus;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (disposed || !latest.current.props.visible || !container.clientWidth || !container.clientHeight) return;
        try {
          if (!instance) {
            instance = openView(container, latest.current.options, {
              directory, shell: setShellName, state: report, size: setSize, scroll: setScrolled,
              focus: value => latest.current.props.onFocusChange(value),
              update: (next, entries) => {
                setInfo(next);
                setBlocks(entries);
                latest.current.props.onDirectoryChange(next.cwd);
              },
              find, openLink, notice: notify,
              escape: () => {
                if (!latest.current.panel) return false;
                setPanel(undefined);
                return true;
              },
            });
            setView(instance);
          } else instance.layout();
          if (needsFocus && latest.current.props.current && !latest.current.panel
            && !instance.terminal.options.disableStdin && !document.querySelector('[data-slot="dialog-content"]')) {
            instance.terminal.focus();
          }
          needsFocus = false;
        } catch {
          failed = true;
          instance?.dispose();
          report({ status: 'error', message: '无法启动本地终端，请重新打开。' });
        }
      });
    }
    layout.current = render;
    const observer = new ResizeObserver(() => render());
    observer.observe(container);
    void document.fonts.ready.then(() => render());
    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      instance?.dispose();
      layout.current = undefined;
    };
  }, [tabId, generation]);

  useEffect(() => {
    view?.configure(options);
    layout.current?.();
  }, [theme, preferences, fontSize, fontFamily]);

  useEffect(() => {
    if (!current) setPanel(undefined);
    if (!visible) {
      view?.terminal.blur();
      return;
    }
    layout.current?.(current);
    if (!current) return;
    const fallback = registerEditorFocusFallback(() => layout.current?.(true));
    const listeners = createAsyncListenerRegistry();
    void listeners.add(listen('menu-find', () => {
      if (latest.current.props.current && !document.querySelector('[data-slot="dialog-content"]')) find();
    })).catch(() => {});
    return () => { fallback(); listeners.dispose(); };
  }, [visible, current, generation]);

  function restart() {
    props.onStateChange('starting');
    setNotice(undefined);
    setScrolled(false);
    setState(undefined);
    setShellName(undefined);
    setPanel(undefined);
    setBlocks([]);
    setInfo({ cwd: directory ?? '', branch: '', running: false });
    setView(undefined);
    setGeneration(n => n + 1);
  }
  const tools = current && document.getElementById('terminal-tools');
  const ended = state?.status === 'error' || state?.status === 'exited';
  const result = info.result !== dismissedSuccess ? info.result : undefined;
  const label = state?.status === 'running' ? '已连接' : state?.status === 'exited' ? '已退出'
    : state?.status === 'error' ? '终端异常' : '正在启动';

  return (
    <section className="terminal-surface" aria-label={shellName ?? '本地终端'} data-selected={current} data-split={!!direction}>
      {tools && createPortal(<>
        <span data-tauri-drag-region className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={info.cwd}>
          {info.cwd || shellName || '本地终端'}
        </span>
        {info.branch && <span className="mx-2 inline-flex min-w-0 max-w-[22%] items-center gap-1 text-xs text-muted-foreground" title={info.branch}>
          <GitBranch size={13} className="shrink-0" /><span className="truncate">{info.branch}</span>
        </span>}
        <Action label="查找终端" shortcut={formatAccel(isMac ? 'Cmd+F' : shortcut)} pressed={panel === 'find'}
          run={() => panel === 'find' ? closePanel() : find()}><Search /></Action>
        <Action label="命令区块" pressed={panel === 'blocks'}
          run={() => panel === 'blocks' ? closePanel() : setPanel('blocks')}><ListTree /></Action>
        <Action label="清屏" run={() => {
          if (!view) return;
          if (view.terminal.buffer.active.type !== 'normal') return notify('请先退出全屏程序');
          closePanel();
          view.clear();
        }}><Eraser /></Action>
        <Action label="左右分屏" pressed={direction === 'row'} run={() => props.onSplit('row', info.cwd || directory)}><Columns2 /></Action>
        <Action label="上下分屏" pressed={direction === 'column'} run={() => props.onSplit('column', info.cwd || directory)}><Rows2 /></Action>
        <Action label="终端设置" run={props.onSettings}><SlidersHorizontal /></Action>
      </>, tools)}
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden px-4 py-3">
        <div ref={host} className="h-full w-full" onPointerDownCapture={() => setPanel(undefined)} />
      </div>
      {view && current && panel !== 'blocks' && (
        <Reveal open={panel === 'find'}>
          <TerminalFind terminal={view.terminal} search={view.search}
            request={request} theme={theme} close={closePanel} />
        </Reveal>
      )}
      {view && current && panel === 'blocks' && <TerminalJournal terminal={view.terminal} commands={view.commands}
        blocks={blocks} close={closePanel} notice={notify} />}
      {notice && <div role="status" className={'terminal-notice ' + (notice.error ? 'text-destructive' : 'text-foreground')}>{notice.text}</div>}
      {scrolled && <FocusSafeButton variant="outline" size="sm" className="terminal-return"
        onClick={() => { view?.terminal.scrollToBottom(); closePanel(); }}><ArrowDown size={13} />回到底部</FocusSafeButton>}
      {ended && <div role="status" className="flex min-h-9 shrink-0 items-center gap-2 border-t border-border bg-card px-3 py-1 text-xs text-muted-foreground">
        {state.status === 'error' ? <span className="text-destructive">{state.message}</span>
          : <span>进程已退出{state.code != null && '（退出码 ' + state.code + '）'}</span>}
        <FocusSafeButton variant="outline" size="sm" className="ml-auto shrink-0" onClick={restart}>
          <RotateCcw size={13} />重新打开
        </FocusSafeButton>
      </div>}
      <footer className="terminal-footer" aria-label="终端状态">
        <span className="inline-flex shrink-0 items-center gap-1.5" role="status">
          <i className={'size-1.5 rounded-full ' + (state?.status === 'error' ? 'bg-destructive' : ended ? 'bg-muted-foreground' : 'bg-primary')} />
          {label}
        </span>
        {shellName && <span className="terminal-shell" title={view?.isolated ? '隔离环境' : '用户环境'}>
          {shellName}{view?.isolated && ' · 隔离'}
        </span>}
        {!ended && (info.running || result) && (
          <span key={info.running ? 'run' : 'done'} className={'terminal-result ' + (result?.code ? 'text-destructive' : 'text-primary')}>
            {info.running ? '执行中…' : result && <>
              {result.code ? 'Exit ' + result.code : <><Check size={12} /> 成功</>} · {elapsed(result.ms)}
            </>}
          </span>
        )}
        <span className="flex-1" />
        <span className="terminal-encoding">UTF-8</span>
        <span className="terminal-size">{size.cols} × {size.rows}</span>
        {direction && <Action label="关闭此分屏" run={props.onClose}><X /></Action>}
      </footer>
    </section>
  );
}
