import { Terminal } from '@xterm/xterm';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import { useSettingsStore } from '../store/settingsStore';
import { isMac } from '../utils/shortcuts';
import type { ThemeMode } from '../theme/tokens';
import { terminalTheme, type TerminalPreferences } from './appearance';
import { installCommands, type CommandBlock, type CommandInfo } from './commands';
import { installHighlights } from './highlights';
import { linkProvider, webTarget, type Target } from './links';
import { connectTerminal, type TerminalState } from './session';
import { terminalKeyAction } from './keyboard';

interface Options {
  mode: ThemeMode;
  preferences: TerminalPreferences;
  fontSize: number;
  fontFamily: string;
}

interface Callbacks {
  directory: string | null;
  shell: (name: string) => void;
  focus: (value: boolean) => void;
  state: (next: TerminalState) => void;
  update: (info: CommandInfo, blocks: CommandBlock[]) => void;
  size: (next: { cols: number; rows: number }) => void;
  scroll: (scrolled: boolean) => void;
  find: () => void;
  escape: () => boolean;
  openLink: (target: Target) => void;
  notice: (text: string, error?: boolean) => void;
}

function appearance({ mode, preferences, fontSize, fontFamily }: Options) {
  return {
    theme: terminalTheme(mode),
    fontSize: preferences.fontSize ?? fontSize,
    fontFamily: preferences.fontFamily ?? fontFamily,
    lineHeight: preferences.lineHeight,
    cursorStyle: preferences.cursorStyle,
    cursorBlink: preferences.cursorBlink,
  };
}

export function openView(host: HTMLElement, options: Options, callbacks: Callbacks) {
  let disposed = false;
  let focused = false;
  let scrolled = false;
  function activate(e: MouseEvent, target?: Target) {
    if (!target || !(isMac ? e.metaKey : e.ctrlKey) || e.button !== 0 || disposed) return;
    e.preventDefault();
    callbacks.openLink(target);
  }
  const terminal = new Terminal({
    ...appearance(options),
    cursorWidth: 2, minimumContrastRatio: 4.5, scrollback: 5000,
    allowProposedApi: true,
    linkHandler: { activate: (e, text) => activate(e, webTarget(text)) },
  });
  const fit = new FitAddon();
  const search = new SearchAddon();
  terminal.loadAddon(new Unicode11Addon());
  terminal.unicode.activeVersion = '11';
  terminal.loadAddon(fit);
  terminal.loadAddon(search);
  terminal.open(host);
  fit.fit();
  callbacks.size({ cols: terminal.cols, rows: terminal.rows });
  const commands = installCommands(terminal, callbacks.directory, callbacks.update);
  const links = terminal.registerLinkProvider({
    provideLinks: (y, done) => {
      if (terminal.buffer.active.type === 'alternate') return done(undefined);
      linkProvider(terminal.buffer.normal, commands.cwdAt, activate).provideLinks(y, done);
    },
  });
  let highlights = installHighlights(terminal, options.mode, options.preferences);
  const focus = () => { focused = true; callbacks.focus(true); };
  const blur = () => { if (focused) callbacks.focus(false); focused = false; };
  terminal.textarea?.setAttribute('aria-label', '本地终端');
  terminal.textarea?.addEventListener('focus', focus);
  terminal.textarea?.addEventListener('blur', blur);
  terminal.attachCustomKeyEventHandler(event => {
    const action = terminalKeyAction(event, isMac, terminal.hasSelection(), useSettingsStore.getState().settings.shortcuts);
    if (event.type === 'keydown') {
      if (action === 'find') {
        event.preventDefault();
        callbacks.find();
      } else if (action === 'copy') {
        event.preventDefault();
        if (terminal.hasSelection()) {
          const fail = () => { if (!disposed) callbacks.notice('复制失败，请按 Ctrl+C 重试', true); };
          if (!navigator.clipboard?.writeText) fail();
          else void navigator.clipboard.writeText(terminal.getSelection()).then(
            () => { if (!disposed) callbacks.notice('已复制'); }, fail);
        }
      } else if (event.key === 'Escape' && !event.isComposing && callbacks.escape()) {
        event.preventDefault();
        return false;
      }
    }
    return action === 'terminal';
  });
  // Changing the startup preference must never reconnect an existing PTY.
  const { isolated } = options.preferences;
  const session = connectTerminal({
    cwd: callbacks.directory, cols: terminal.cols, rows: terminal.rows,
    isolated, onShell: callbacks.shell,
    render: (data, done) => terminal.write(data, done),
    onState: next => {
      if (disposed) return;
      if (next.status !== 'running') {
        terminal.options.disableStdin = true;
        terminal.blur();
      }
      callbacks.state(next);
    },
  });
  terminal.onData(text => session.write(text));
  terminal.onBinary(bytes => session.write(bytes, true));
  terminal.onResize(size => { callbacks.size(size); session.resize(size); });
  terminal.onScroll(() => {
    const buffer = terminal.buffer.active;
    const next = buffer.viewportY < buffer.baseY;
    if (scrolled !== next) callbacks.scroll(scrolled = next);
  });
  return {
    terminal, commands, search, isolated,
    layout: () => fit.fit(),
    configure(next: Options) {
      terminal.options = appearance(next);
      highlights.dispose();
      highlights = installHighlights(terminal, next.mode, next.preferences);
    },
    clear() {
      if (terminal.buffer.active.type !== 'normal') return;
      search.clearDecorations();
      commands.clear();
      scrolled = false;
      callbacks.scroll(false);
    },
    dispose() {
      disposed = true;
      terminal.textarea?.removeEventListener('focus', focus);
      terminal.textarea?.removeEventListener('blur', blur);
      blur();
      session.dispose();
      commands.dispose();
      links.dispose();
      highlights.dispose();
      terminal.dispose();
    },
  };
}

export type TerminalView = ReturnType<typeof openView>;
