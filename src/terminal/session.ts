import { Channel, invoke } from '@tauri-apps/api/core';

type TerminalEvent =
  | { type: 'shell'; name: string }
  | { type: 'data'; data: string }
  | { type: 'exit'; code: number | null }
  | { type: 'error'; message: string };

export type TerminalState =
  | { status: 'running' }
  | { status: 'exited'; code: number | null }
  | { status: 'error'; message: string };

interface TerminalSize {
  cols: number;
  rows: number;
}

interface SessionOptions extends TerminalSize {
  cwd: string | null;
  isolated?: boolean;
  onShell: (name: string) => void;
  render: (data: string, onParsed: () => void) => void;
  onState: (state: TerminalState) => void;
}

// Leave room for UTF-8 expansion under the 64 KiB per-write limit. Never split
// the surrogate pair of a pasted character between two IPC messages.
function* chunks(text: string) {
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + 16384);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    yield text.slice(start, end);
    start = end;
  }
}

export function connectTerminal({ cwd, cols, rows, isolated = false, render, onShell, onState }: SessionOptions) {
  let closed = false;
  let id: string | undefined;
  let pendingAcks = 0;
  const stream = new Channel<TerminalEvent>();

  const close = () => {
    if (!id) return;
    void invoke('terminal_close', { id }).catch(() => {});
    id = undefined;
  };

  function finish(state?: TerminalState) {
    if (closed) return;
    closed = true;
    stream.onmessage = () => {};
    if (state?.status !== 'exited') close();
    if (state) onState(state);
  }

  const fail = (error: unknown) => finish({
    status: 'error',
    message: typeof error === 'string' ? error : '终端连接中断，请重新打开。',
  });

  // The first output can arrive before terminal_open resolves. ACK only
  // parsed chunks, independently of potentially blocked stdin writes.
  function acknowledge() {
    if (closed) return;
    if (!id) pendingAcks++;
    else void invoke('terminal_ack', { id }).catch(fail);
  }

  stream.onmessage = (event) => {
    if (closed) return;
    if (event.type === 'data') render(event.data, acknowledge);
    else if (event.type === 'shell') onShell(event.name);
    else if (event.type === 'exit') finish({ status: 'exited', code: event.code });
    else fail(event.message);
  };

  const opened = invoke<string>('terminal_open', { cwd, cols, rows, isolated, stream })
    .then((sessionId) => {
      id = sessionId;
      if (closed) return close();
      for (let n = 0; n < pendingAcks; n++) acknowledge();
      onState({ status: 'running' });
    })
    .catch(fail);

  // Preserve input order even when the user types during startup or pastes
  // more than one IPC frame. Resize requests must not wait on stdin.
  let writes = opened;
  let resizes = opened;
  return {
    write(data: string, binary = false) {
      if (closed || !data) return;
      writes = writes.then(async () => {
        for (const chunk of chunks(data)) {
          if (closed || !id) return;
          await invoke('terminal_write', { id, data: chunk, binary });
        }
      }).catch(fail);
    },
    resize({ cols, rows }: TerminalSize) {
      if (closed) return;
      resizes = resizes.then(async () => {
        if (!closed && id) await invoke('terminal_resize', { id, cols, rows });
      }).catch(fail);
    },
    dispose: () => finish(),
  };
}
