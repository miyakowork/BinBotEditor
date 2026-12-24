import { useEffect, useRef, useState } from 'react';
import { Terminal, type ITheme } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { RotateCcw } from 'lucide-react';
import { useSettingsStore } from '../store/settingsStore';
import { connectTerminal, type TerminalState } from '../terminal/session';
import { terminalKeyAction } from '../terminal/keyboard';
import {
  COLOR_TOKENS, EFFECT_TOKENS, SYNTAX_TOKENS,
  LIGHT_COLOR_TOKENS, LIGHT_EFFECT_TOKENS, LIGHT_SYNTAX_TOKENS, type ThemeMode,
} from '../theme/tokens';
import { registerEditorFocusFallback } from '../utils/focusCoordinator';
import { isMac } from '../utils/shortcuts';
import type { TerminalStatus } from '../utils/workspaceTabs';
import FocusSafeButton from './ui/FocusSafeButton';

interface TerminalPaneProps {
  tabId: string;
  active: boolean;
  directory: string | null;
  theme: ThemeMode;
  onStateChange: (tabId: string, status: TerminalStatus) => void;
  onFocusChange: (focused: boolean) => void;
}

function terminalTheme(mode: ThemeMode): ITheme {
  const light = mode === 'light';
  const colors = light ? LIGHT_COLOR_TOKENS : COLOR_TOKENS;
  const syntax = light ? LIGHT_SYNTAX_TOKENS : SYNTAX_TOKENS;
  return {
    background: colors.background,
    foreground: colors.foreground,
    cursor: colors.primary,
    cursorAccent: colors.background,
    selectionBackground: (light ? LIGHT_EFFECT_TOKENS : EFFECT_TOKENS)['selection-bg'],
    red: colors.destructive,
    green: syntax['syn-str'],
    blue: syntax['syn-fn'],
    yellow: syntax['syn-num'],
    cyan: syntax['syn-typ'],
    magenta: syntax['syn-kw'],
    brightBlack: colors['muted-foreground'],
  };
}

export default function TerminalPane(props: TerminalPaneProps) {
  const { tabId, active, theme } = props;
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const instance = useRef<{ terminal: Terminal; layout: (focus?: boolean) => void }>();
  const [generation, setGeneration] = useState(0);
  const [state, setState] = useState<TerminalState | null>(null);
  const [copyError, setCopyError] = useState(false);
  const fontSize = useSettingsStore((s) => s.settings.fontSize);
  const fontFamily = useSettingsStore((s) => s.settings.fontFamily);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const settings = useSettingsStore.getState().settings;
    const terminal = new Terminal({
      theme: terminalTheme(latest.current.theme),
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily,
      lineHeight: 1.25,
      cursorStyle: 'bar',
      cursorWidth: 2,
      cursorBlink: true,
      minimumContrastRatio: 4.5,
      scrollback: 5000,
      allowProposedApi: false,
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    let session: ReturnType<typeof connectTerminal> | undefined;
    let disposed = false;
    let focused = false;
    let mounted = false;
    let frame = 0;
    let needsFocus = true;

    const reportFocus = (value: boolean) => {
      if (focused === value) return;
      focused = value;
      latest.current.onFocusChange(value);
    };
    const focus = () => reportFocus(true);
    const blur = () => reportFocus(false);
    const onState = (next: TerminalState) => {
      if (disposed) return;
      if (next.status !== 'running') {
        terminal.options.disableStdin = true;
        terminal.blur();
      }
      setState(next);
      latest.current.onStateChange(tabId, next.status);
    };

    terminal.attachCustomKeyEventHandler((event) => {
      const action = terminalKeyAction(event, isMac, terminal.hasSelection(), useSettingsStore.getState().settings.shortcuts);
      if (action === 'copy' && event.type === 'keydown') {
        event.preventDefault();
        if (terminal.hasSelection() && !navigator.clipboard?.writeText) {
          setCopyError(true);
        } else if (terminal.hasSelection()) {
          void navigator.clipboard.writeText(terminal.getSelection()).then(
            () => { if (!disposed) setCopyError(false); },
            () => { if (!disposed) setCopyError(true); },
          );
        }
      }
      return action === 'terminal';
    });

    function mount(element: HTMLDivElement) {
      mounted = true;
      terminal.open(element);
      fit.fit();
      terminal.textarea?.setAttribute('aria-label', '本地终端');
      terminal.textarea?.addEventListener('focus', focus);
      terminal.textarea?.addEventListener('blur', blur);
      session = connectTerminal({
        cwd: latest.current.directory,
        cols: terminal.cols,
        rows: terminal.rows,
        render: (data, done) => terminal.write(data, done),
        onState,
      });
      terminal.onData((text) => session?.write(text));
      terminal.onBinary((bytes) => session?.write(bytes, true));
      terminal.onResize(session.resize);
    }

    // Wait for a visible layout before opening the PTY. React StrictMode's
    // throwaway mount is cancelled before the first animation frame.
    function layout(requestFocus = false) {
      if (disposed || !latest.current.active) return;
      needsFocus ||= requestFocus;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (disposed || !latest.current.active || !container?.clientWidth || !container.clientHeight) return;
        try {
          if (!mounted) mount(container);
          else fit.fit();
          if (needsFocus && !terminal.options.disableStdin && !document.querySelector('[data-slot="dialog-content"]')) {
            terminal.focus();
          }
          needsFocus = false;
        } catch {
          session?.dispose();
          onState({ status: 'error', message: '无法启动本地终端，请重新打开。' });
        }
      });
    }
    instance.current = { terminal, layout };
    const observer = new ResizeObserver(() => layout());
    observer.observe(container);
    void document.fonts.ready.then(() => layout());
    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      session?.dispose();
      terminal.textarea?.removeEventListener('focus', focus);
      terminal.textarea?.removeEventListener('blur', blur);
      blur();
      terminal.dispose();
      instance.current = undefined;
    };
  }, [tabId, generation]);

  useEffect(() => {
    const view = instance.current;
    if (!view) return;
    view.terminal.options.theme = terminalTheme(theme);
    view.terminal.options.fontSize = fontSize;
    view.terminal.options.fontFamily = fontFamily;
    view.layout();
  }, [theme, fontSize, fontFamily]);

  useEffect(() => {
    const view = instance.current;
    if (!view) return;
    if (!active) {
      view.terminal.blur();
      return;
    }
    view.layout(true);
    return registerEditorFocusFallback(() => view.layout(true));
  }, [active, tabId, generation]);

  const restart = () => {
    latest.current.onStateChange(tabId, 'starting');
    setCopyError(false);
    setState(null);
    setGeneration((n) => n + 1);
  };
  const ended = state?.status === 'error' || state?.status === 'exited';
  return (
    <section data-terminal-pane={tabId} aria-label="终端" className="relative flex h-full w-full min-h-0 min-w-0 flex-col bg-background">
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden px-3 py-2">
        <div ref={host} className="h-full w-full" />
      </div>
      {!state && <span role="status" className="pointer-events-none absolute bottom-2 right-3 text-xs text-muted-foreground">正在启动终端…</span>}
      {(ended || copyError) && (
        <div role="status" className="flex min-h-9 shrink-0 items-center gap-3 border-t border-border bg-card px-3 py-1 text-xs text-muted-foreground">
          {state?.status === 'error' ? (
            <span className="min-w-0 break-words text-destructive">{state.message}</span>
          ) : state?.status === 'exited' ? (
            <span>进程已退出{state.code != null && `（退出码 ${state.code}）`}</span>
          ) : '复制失败，请选中文本后按 Ctrl+C 重试。'}
          {ended && (
            <FocusSafeButton variant="outline" size="sm" className="ml-auto shrink-0" onClick={restart}>
              <RotateCcw className="h-3.5 w-3.5" />
              重新打开
            </FocusSafeButton>
          )}
        </div>
      )}
    </section>
  );
}
