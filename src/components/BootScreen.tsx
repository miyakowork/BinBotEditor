import { useEffect, useRef, useState } from 'react';
const appIcon = new URL('../../icon-source.svg', import.meta.url).href;
import { getBootState, subscribeBootState } from '../utils/boot';

interface BootScreenProps {
  leaving?: boolean;
}

function BootScreen({ leaving = false }: BootScreenProps) {
  const initial = getBootState();
  const [status, setStatus] = useState(initial.status);
  const [progress, setProgress] = useState(initial.progress);
  const [swapping, setSwapping] = useState(false);
  const displayedStatus = useRef(initial.status);
  const pendingStatus = useRef<string | null>(null);
  const swapTimer = useRef<number | null>(null);

  useEffect(() => {
    // 内联首帧启动层（index.html）与 React 启动层外观一致，挂载后即可移除。
    document.getElementById('boot')?.remove();

    // 重新订阅（如 StrictMode 双挂载）时先对齐当前状态，避免丢失启动阶段更新。
    if (swapTimer.current !== null) {
      window.clearTimeout(swapTimer.current);
      swapTimer.current = null;
    }
    pendingStatus.current = null;
    const current = getBootState();
    displayedStatus.current = current.status;
    setProgress(current.progress);
    setStatus(current.status);
    setSwapping(false);

    const applyPendingStatus = () => {
      swapTimer.current = null;
      if (pendingStatus.current === null) return;
      displayedStatus.current = pendingStatus.current;
      pendingStatus.current = null;
      setStatus(displayedStatus.current);
      setSwapping(false);
    };

    const unsubscribe = subscribeBootState((next) => {
      setProgress(next.progress);
      if (next.status === displayedStatus.current) {
        pendingStatus.current = null;
        if (swapTimer.current !== null) {
          window.clearTimeout(swapTimer.current);
          swapTimer.current = null;
        }
        setSwapping(false);
        return;
      }
      pendingStatus.current = next.status;
      setSwapping(true);
      if (swapTimer.current === null) {
        swapTimer.current = window.setTimeout(applyPendingStatus, 120);
      }
    });

    return () => {
      unsubscribe();
      if (swapTimer.current !== null) {
        window.clearTimeout(swapTimer.current);
        swapTimer.current = null;
      }
      pendingStatus.current = null;
    };
  }, []);

  return (
    <div
      className={`boot-screen${leaving ? ' boot-screen-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="BinBot Editor 正在启动"
    >
      <div className="boot-center">
        <img className="boot-logo" src={appIcon} alt="" draggable={false} />
        <div className="boot-title">BinBot Editor</div>
        <div className={`boot-status${swapping ? ' is-swapping' : ''}`}>{status}</div>
      </div>
      <div className="boot-progress" role="progressbar" aria-label="启动进度">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="boot-version">v0.18.2</div>
    </div>
  );
}

export default BootScreen;
