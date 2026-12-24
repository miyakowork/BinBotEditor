import type { IBuffer, IMarker, Terminal } from '@xterm/xterm';

export type Result = { code: number; ms: number };
export type CommandInfo = { cwd: string; branch: string; running: boolean; result?: Result };
type Point = { marker: IMarker; x: number };
export type CommandBlock = Result & {
  id: number;
  command: string;
  cwd: string;
  input: Point;
  output: Point;
  end: Point;
};

export function elapsed(ms: number) {
  return ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(2) + ' s';
}

// Markers track scrollback trims and reflow. Never keep a second transcript.
export function readRange(buffer: IBuffer, start: Point, end: Point, limit = 1024 * 1024) {
  const first = start.marker.line;
  const last = end.marker.line;
  if (first < 0 || last < first) return '';
  let text = '';
  for (let row = first; row <= last; row++) {
    const line = buffer.getLine(row);
    if (!line) break;
    if (row !== first && !line.isWrapped) text += '\n';
    text += line.translateToString(row === last || !buffer.getLine(row + 1)?.isWrapped,
      row === first ? start.x : 0, row === last ? end.x : undefined);
    if (text.length > limit) return text.slice(0, limit) + '\n…';
  }
  return text.replace(/\n$/, '');
}

export function metadata(data: string) {
  // Treat OSC as untrusted display hints. A process can print arbitrary OSC.
  if (data.length > 4096 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(data)) return;
  if (data === 'A' || data === 'B' || data === 'C') return { type: data } as const;
  const done = /^D;(-?\d{1,10});(\d{1,13})$/.exec(data);
  if (done) return { type: 'D', code: Number(done[1]), ms: Number(done[2]) } as const;
  if (data.startsWith('P;Cwd=') && /^(?:\/(?!\/)|[a-z]:[\\/])/i.test(data.slice(6))) {
    return { type: 'cwd', value: data.slice(6) } as const;
  }
  if (data.startsWith('P;Branch=')) return { type: 'branch', value: data.slice(9, 265) } as const;
}

export function installCommands(terminal: Terminal, directory: string | null,
  notify: (info: CommandInfo, blocks: CommandBlock[]) => void) {
  let info: CommandInfo = { cwd: directory ?? '', branch: '', running: false };
  let entries: CommandBlock[] = [];
  let input: Point | undefined;
  let output: Point | undefined;
  let command = '';
  let sequence = 0;
  const point = () => ({ marker: terminal.registerMarker(), x: terminal.buffer.normal.cursorX });
  function release(block: CommandBlock) {
    block.input.marker.dispose();
    block.output.marker.dispose();
    block.end.marker.dispose();
  }
  function discard() {
    input?.marker.dispose();
    output?.marker.dispose();
    input = output = undefined;
    command = '';
  }
  function prune() {
    entries = entries.filter((entry, index) => {
      if (entry.input.marker.line >= 0 && index < 100) return true;
      release(entry);
      return false;
    });
  }
  const handler = terminal.parser.registerOscHandler(633, (data) => {
    if (terminal.buffer.active.type !== 'normal') return true;
    const event = metadata(data);
    if (!event) return true;
    switch (event.type) {
      case 'A':
        discard();
        prune();
        info = { ...info, running: false };
        break;
      case 'B':
        // zle may repaint the prompt several times while the line is edited.
        if (!input || input.marker.isDisposed) input = point();
        return true;
      case 'C':
        if (output) return true;
        output = point();
        if (input) command = readRange(terminal.buffer.normal, input, output, 8192).trimEnd();
        info = { ...info, running: true, result: undefined };
        break;
      case 'D': {
        const result = { code: event.code, ms: event.ms };
        info = { ...info, running: false, result };
        if (input && output && command.trim() && !input.marker.isDisposed && !output.marker.isDisposed) {
          const block = { id: ++sequence, cwd: info.cwd, command, input, output, end: point(), ...result };
          entries = [block, ...entries];
          input = output = undefined;
          prune();
        }
        discard();
        break;
      }
      case 'cwd':
      case 'branch':
        info = { ...info, [event.type]: event.value };
        break;
    }
    notify(info, entries);
    return true;
  });
  return {
    read: (block: CommandBlock) => readRange(terminal.buffer.normal, block.output, block.end, Infinity).trimEnd(),
    atEmptyPrompt: () => {
      const buffer = terminal.buffer.active;
      return buffer.type === 'normal' && !info.running && !!input &&
        input.marker.line === buffer.baseY + buffer.cursorY && buffer.cursorX === input.x &&
        !buffer.getLine(input.marker.line)?.translateToString(true, input.x).trim();
    },
    cwdAt(row: number) {
      return entries.find(b => b.input.marker.line >= 0 && b.input.marker.line <= row && b.end.marker.line >= row)?.cwd ?? info.cwd;
    },
    clear() {
      const buffer = terminal.buffer.normal;
      const keepPrompt = !info.running && input?.marker.line === buffer.baseY + buffer.cursorY;
      const x = input?.x ?? 0;
      discard();
      terminal.clear();
      if (keepPrompt) input = { ...point(), x };
      entries.forEach(release);
      entries = [];
      notify(info, entries);
    },
    dispose() {
      handler.dispose();
      discard();
      entries.forEach(release);
    },
  };
}
