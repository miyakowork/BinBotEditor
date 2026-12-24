import { Fragment, useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '../theme/tokens';
import type { TerminalStatus } from '../utils/workspaceTabs';
import TerminalSurface from './TerminalSurface';
import TerminalCloseDialog from './TerminalCloseDialog';
import TerminalPreferences from './TerminalPreferences';
import './TerminalPane.css';

interface TerminalPaneProps {
  tabId: string;
  active: boolean;
  directory: string | null;
  theme: ThemeMode;
  onStateChange: (tabId: string, status: TerminalStatus) => void;
  onFocusChange: (focused: boolean) => void;
}

type Split = { id: number; directory: string | null; status: TerminalStatus };
export type SplitDirection = 'row' | 'column';

export default function TerminalPane({ tabId, active, directory, theme, onStateChange, onFocusChange }: TerminalPaneProps) {
  const root = useRef<HTMLElement>(null);
  const next = useRef(1);
  const [panes, setPanes] = useState<Split[]>([{ id: 0, directory, status: 'starting' }]);
  const live = useRef(panes);
  const [selected, select] = useState(0);
  const directories = useRef(new Map<number, string>());
  const [direction, setDirection] = useState<SplitDirection>('row');
  const [ratio, setRatio] = useState(50);
  const [closing, setClosing] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const horizontal = direction === 'row';
  const split = panes.length > 1;

  // The parent tab must still ask before closing when only the other split is live.
  function update(items: Split[]) {
    live.current = items;
    setPanes(items);
    const states = items.map(item => item.status);
    const status = states.includes('running') ? 'running' : states.includes('starting') ? 'starting'
      : states.includes('error') ? 'error' : 'exited';
    onStateChange(tabId, status);
  }
  function add(direction: SplitDirection, cwd: string | null) {
    setDirection(direction);
    setRatio(50);
    if (live.current.length > 1) return;
    const id = next.current++;
    update([...live.current, { id, directory: cwd, status: 'starting' }]);
    select(id);
  }
  useEffect(() => {
    const splitTab = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.tabId !== tabId || (detail.direction !== 'row' && detail.direction !== 'column')) return;
      add(detail.direction, directories.current.get(live.current[0].id) || live.current[0].directory);
    };
    window.addEventListener('binbot-split-terminal', splitTab);
    return () => window.removeEventListener('binbot-split-terminal', splitTab);
  }, [tabId]);
  useEffect(() => {
    if (!active) {
      setClosing(null);
      setSettings(false);
    }
  }, [active]);
  function remove(id: number) {
    const remaining = live.current.filter(item => item.id !== id);
    if (remaining.length !== 1) return;
    directories.current.delete(id);
    update(remaining);
    select(remaining[0].id);
  }
  function resize(value: number) {
    setRatio(Math.min(78, Math.max(22, value)));
  }

  return (
    <section ref={root} data-terminal-pane={tabId} aria-label="终端" className="relative flex h-full w-full min-h-0 min-w-0 bg-background"
      style={{ flexDirection: direction }}>
      {panes.map(({ id, status, directory: cwd }, i) => (
        <Fragment key={id}>
          {i === 1 && (<>
            {/* focus-policy: split-resize - Pointer capture owns drag. Arrow keys adjust the same separator. */}
            <div data-focus-policy-exception="split-resize" role="separator" aria-label="调整终端分屏比例" aria-orientation={horizontal ? 'vertical' : 'horizontal'}
              aria-valuenow={Math.round(ratio)} aria-valuemin={22} aria-valuemax={78} tabIndex={0}
              className={'terminal-divider ' + (horizontal ? 'w-px cursor-col-resize' : 'h-px cursor-row-resize')}
              onDoubleClick={() => setRatio(50)}
              onKeyDown={e => {
                if (e.key === (horizontal ? 'ArrowRight' : 'ArrowDown')) resize(ratio + 3);
                else if (e.key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) resize(ratio - 3);
                else return;
                e.preventDefault();
              }}
              onPointerDown={e => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={e => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const rect = root.current!.getBoundingClientRect();
                resize(100 * (horizontal ? (e.clientX - rect.left) / rect.width : (e.clientY - rect.top) / rect.height));
              }}
            />
          </>)}
          <div className="min-h-0 min-w-0 overflow-hidden" style={{ flex: split && !i ? '0 0 ' + ratio + '%' : '1 1 0%' }}
            onPointerDownCapture={() => select(id)} onFocusCapture={() => select(id)}>
            <TerminalSurface tabId={tabId} directory={cwd} theme={theme} visible={active}
              current={active && id === selected} direction={split ? direction : undefined}
              onFocusChange={onFocusChange}
              onDirectoryChange={path => directories.current.set(id, path)}
              onStateChange={status => update(live.current.map(p => p.id === id ? { ...p, status } : p))}
              onSplit={add} onSettings={() => setSettings(true)}
              onClose={() => status === 'running' || status === 'starting' ? setClosing(id) : remove(id)}
            />
          </div>
        </Fragment>
      ))}
      {closing !== null && <TerminalCloseDialog subject="该分屏中的终端" onAnswer={confirmed => {
        if (confirmed) remove(closing);
        setClosing(null);
      }} />}
      {settings && <TerminalPreferences open onClose={() => setSettings(false)} />}
    </section>
  );
}
