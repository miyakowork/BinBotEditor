import type { IBuffer, IBufferLine, IDisposable, IMarker, Terminal } from '@xterm/xterm';
import type { ThemeMode } from '../theme/tokens.ts';
import { terminalTheme, type TerminalPreferences } from './appearance.ts';
import { targets } from './links.ts';

interface Highlight {
  start: number;
  end: number;
  color: string;
}

const LEVELS = {
  red: ['fatal', 'error', 'errors', 'err', 'fail', 'failed', 'failure', 'panic', '错误', '失败', '致命', '异常'],
  yellow: ['warn', 'warning', 'warnings', '警告'],
  green: ['success', 'successful', 'pass', 'passed', 'ok', '成功', '通过'],
  blue: ['info', '信息'],
  brightBlack: ['trace', 'debug', '调试'],
} as const;
const severity = new RegExp(Object.values(LEVELS).flat()
  .map(token => /^[a-z]/.test(token) ? `\\b${token}\\b` : token).join('|'), 'gi');
const timestamp = /\b(?:\d{4}[-/]\d{2}[-/]\d{2}[ T])?(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:[.,]\d{1,9})?(?:Z|[+-]\d\d:\d\d)?\b/g;
const address = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const httpStatus = /(?:\bHTTP\/\d(?:\.\d)?["']?\s+|\bstatus(?:Code)?["']?[\s:=]+)([45]\d\d)\b/gi;
const endsWord = /[\p{L}\p{N}\p{M}_]$/u;
const startsWord = /^[\p{L}\p{N}\p{M}_]/u;
const MAX_LINE_MATCHES = 24;
const MAX_VISIBLE_MARKS = 256;

export function createLogMatcher(mode: ThemeMode, preferences: TerminalPreferences) {
  const palette = terminalTheme(mode);
  const levelColors = new Map<string, string>();
  for (const [color, tokens] of Object.entries(LEVELS)) {
    for (const token of tokens) levelColors.set(token, palette[color as keyof typeof LEVELS]);
  }
  // Escape every metacharacter. No user-supplied regular expressions run on PTY output.
  const rules = preferences.rules.filter(rule => rule.keyword).map(rule => ({
    ...rule,
    expression: new RegExp(rule.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), rule.caseSensitive ? 'gu' : 'giu'),
  }));
  return (line: string): Highlight[] => {
    const matches: Highlight[] = [];
    if (!line || /^\s*(?:[❯➜$#%>]|PS .{1,160}>|echo|printf|write-host)\s/i.test(line)) return matches;
    function add(start: number, token: string, color: string) {
      const end = start + token.length;
      if (matches.length < MAX_LINE_MATCHES && !matches.some(m => start < m.end && end > m.start)) {
        matches.push({ start, end, color });
      }
    }
    function sorted() { return matches.sort((a, b) => a.start - b.start); }
    for (const rule of rules) {
      for (const m of line.matchAll(rule.expression)) {
        const i = m.index!;
        if (rule.wholeWord && (endsWord.test(line.slice(Math.max(0, i - 2), i))
          || startsWord.test(line.slice(i + m[0].length, i + m[0].length + 2)))) continue;
        add(i, m[0], rule.color);
        if (matches.length === MAX_LINE_MATCHES) return sorted();
      }
    }
    if (!preferences.highlightLogs) return sorted();
    // One scan per logical line, never per display cell. Only the label and
    // offset matter here. The link provider resolves the real working directory.
    if (/[\\/]/.test(line) || (line.includes('.') && /[:(]\d/.test(line))) {
      for (const { index, label, target } of targets(line, '.')) {
        add(index, label, 'url' in target ? palette.cyan : palette.blue);
      }
    }
    for (const m of line.matchAll(severity)) {
      const i = m.index!;
      const before = line.slice(Math.max(0, i - 32), i);
      const after = line.slice(i + m[0].length, i + m[0].length + 10);
      if (/[./\\'"\x60-]$/.test(before) || /^(?:[\\/'"\x60-]|\.\w)/.test(after)) continue;
      if (/(?:^|[\s[(=])(?:0+|no|zero|without)\s*$/i.test(before)
        || /(?:[未不无没]|没有)\s*$/.test(before) || /^\s*[:=]\s*0\b/.test(after)) continue;
      const token = m[0].toLowerCase();
      if (m[0] !== m[0].toUpperCase() && before.trim() && !/(?:[[(:|\]]|\d)\s*$/.test(before)) continue;
      add(i, m[0], levelColors.get(token)!);
    }
    for (const m of line.matchAll(timestamp)) add(m.index!, m[0], palette.brightBlack);
    for (const m of line.matchAll(address)) {
      if (m[0].split('.').every(octet => Number(octet) < 256)) add(m.index!, m[0], palette.cyan);
    }
    for (const m of line.matchAll(httpStatus)) {
      add(m.index! + m[0].length - 3, m[1], m[1][0] === '5' ? palette.red : palette.yellow);
    }
    return sorted();
  };
}

// xterm cells can be wide, zero-width continuations or a whole grapheme.
// Translate matched UTF-16 offsets back to display columns only for rows
// containing matches. Never replace text or add escape sequences to the PTY.
function cellRanges(line: IBufferLine, offset: number, cols: number, matches: Highlight[], buffer: IBuffer) {
  const cell = buffer.getNullCell();
  const ranges: Highlight[] = [];
  let index = 0;
  for (let x = 0; x < cols && index < matches.length; x++) {
    const current = line.getCell(x, cell);
    if (!current) break;
    const width = current.getWidth();
    if (!width) continue;
    const end = offset + (current.getChars().length || 1);
    while (index < matches.length && matches[index].end <= offset) index++;
    const match = matches[index];
    if (match && match.start < end && current.isAttributeDefault()) {
      const previous = ranges[ranges.length - 1];
      if (previous?.color === match.color && previous.end === x) previous.end += width;
      else ranges.push({ start: x, end: x + width, color: match.color });
    }
    offset = end;
  }
  return ranges;
}

function visitVisibleLines(terminal: Terminal, match: ReturnType<typeof createLogMatcher>,
  visit: (y: number, ranges: Highlight[]) => void) {
  const buffer = terminal.buffer.active;
  if (buffer.type !== 'normal') return;
  const top = buffer.viewportY;
  const cursor = buffer.baseY + buffer.cursorY;
  const complete = cursor + (terminal.options.disableStdin ? 1 : 0);
  const bottom = Math.min(top + terminal.rows, complete);
  // Reassemble soft-wrapped lines, newest first. Bound work even for long
  // streams without line breaks, and never include unfinished input.
  let budget = MAX_VISIBLE_MARKS;
  let end = bottom;
  while (end < Math.min(bottom + 32, complete) && buffer.getLine(end)?.isWrapped) end++;
  while (end > top && budget > 0) {
    const stop = end;
    end--;
    while (end > Math.max(top - 32, 0) && buffer.getLine(end)?.isWrapped) end--;
    if (buffer.getLine(end)?.isWrapped || buffer.getLine(stop)?.isWrapped) continue;
    const rows: { line: IBufferLine; offset: number }[] = [];
    let text = '';
    for (let y = end; y < stop && text.length <= 8192; y++) {
      const row = buffer.getLine(y);
      if (!row) return;
      rows.push({ line: row, offset: text.length });
      text += row.translateToString(true, 0, terminal.cols);
    }
    if (text.length > 8192) continue;
    const matches = match(text);
    if (matches.length === 0) continue;
    for (let i = 0; i < rows.length && budget > 0; i++) {
      if (end + i < top || end + i >= bottom) continue;
      const { line, offset } = rows[i];
      const ranges = cellRanges(line, offset, terminal.cols, matches, buffer).slice(0, budget);
      if (ranges.length) visit(end + i, ranges);
      budget -= ranges.length;
    }
  }
}

export function installHighlights(terminal: Terminal, mode: ThemeMode, preferences: TerminalPreferences): IDisposable {
  if (!preferences.highlightLogs && !preferences.rules.length) return { dispose() {} };
  const match = createLogMatcher(mode, preferences);
  let active: { marker: IMarker; signature: string }[] = [];
  let frame = 0;
  function clear() {
    for (const { marker } of active) marker.dispose();
    active = [];
  }
  function update() {
    frame = 0;
    const buffer = terminal.buffer.active;
    if (buffer.type !== 'normal') return clear();
    const previous = new Map<number, typeof active[number]>();
    for (const d of active) {
      if (d.marker.isDisposed) continue;
      // Reflow can merge several formerly separate rows into one.
      previous.get(d.marker.line)?.marker.dispose();
      previous.set(d.marker.line, d);
    }
    active = [];
    visitVisibleLines(terminal, match, (y, ranges) => {
      const existing = previous.get(y);
      const signature = JSON.stringify(ranges);
      if (existing?.signature === signature) {
        active.push(existing);
        previous.delete(y);
        return;
      }
      const marker = terminal.registerMarker(y - buffer.baseY - buffer.cursorY);
      for (const range of ranges) {
        terminal.registerDecoration({
          marker, x: range.start, width: range.end - range.start, foregroundColor: range.color, layer: 'bottom',
        });
      }
      active.push({ marker, signature });
    });
    // Disposing a marker also removes all of its associated decorations.
    for (const { marker } of previous.values()) marker.dispose();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  const subscriptions = [
    terminal.onWriteParsed(schedule),
    terminal.onScroll(schedule),
    terminal.onResize(schedule),
    terminal.buffer.onBufferChange(() => { clear(); schedule(); }),
  ];
  schedule();
  return {
    dispose() {
      for (const subscription of subscriptions) subscription.dispose();
      cancelAnimationFrame(frame);
      clear();
    },
  };
}
