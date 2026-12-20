export interface BootState {
  status: string;
  progress: number;
}

type BootListener = (state: BootState) => void;

const INITIAL_BOOT_STATE: BootState = {
  status: '正在启动…',
  progress: 0.12,
};

let bootState: BootState = INITIAL_BOOT_STATE;
const listeners = new Set<BootListener>();

function progressForStatus(status: string): number {
  if (status.startsWith('正在初始化应用')) return 0.2;
  if (status.startsWith('正在恢复活动文件')) return 0.4;
  if (status.startsWith('正在加载') && status.includes('语法')) return 0.6;
  if (status.startsWith('正在打开工作目录')) return 0.8;
  if (status === '就绪') return 1;
  return INITIAL_BOOT_STATE.progress;
}

/** 更新主窗口内启动层的真实启动阶段（阶段文案与进度条同步推进）。 */
export function setBootStatus(status: string): void {
  bootState = { status, progress: progressForStatus(status) };
  for (const listener of listeners) listener(bootState);
}

export function getBootState(): BootState {
  return bootState;
}

export function subscribeBootState(listener: BootListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
