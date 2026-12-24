import type { IBuffer, ILinkProvider } from '@xterm/xterm';
import { joinPath } from '../utils/filePath.ts';

export type Target = { url: string } | { path: string; line: number; column: number };

export function webTarget(text: string): Target | undefined {
  if (!/^https?:\/\//i.test(text) || /[\s\\<>"\u0000-\u001f\u007f]/.test(text)) return;
  try {
    const url = new URL(text);
    if (url.host && !url.username && !url.password) return { url: url.href };
  } catch { /* incomplete URLs are plain text */ }
}

// Match URLs first so the port in http://localhost:3000 never becomes a line.
export function targets(text: string, cwd: string) {
  const result: { index: number; label: string; target: Target }[] = [];
  const pattern = /https?:\/\/[^\s<>"'‘’“”]+|(?:^|[\s([{\x60'"=])((?:[a-z]:[\\/])?[^:<>"'\s()[\]{},]+?)(?::(\d+)(?::(\d+))?|\((\d+),(\d+)\))(?=$|[\s:),\]}'"\x60])|(?:^|[\s([{\x60'"=])((?:[a-z]:[\\/])?(?:\.{0,2}[\\/])?(?:[\w.\-@\p{L}]+[\\/])+[\w.\-@\p{L}]+\.[\w]+)(?=$|[\s:),\]}'"\x60])/giu;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    if (/^https?:/i.test(raw)) {
      let label = raw.replace(/[.,;!?，。；！]+$/u, '');
      if (label.endsWith(')') && !label.includes('(')) label = label.slice(0, -1);
      const target = webTarget(label);
      if (target) result.push({ index: match.index!, label, target });
      continue;
    }
    const name = match[1] || match[6];
    if (!name || /^([\\/]{2}|~[\\/])/.test(name) || !/[\\/.]/.test(name)) continue;
    if (/^(?:HTTP\/\d(?:\.\d)?|(?:\d{1,3}\.){3}\d{1,3})$/i.test(name)) continue;
    const path = /^(?:\/|[a-z]:[\\/])/i.test(name) ? name : cwd ? joinPath(cwd, name) : '';
    const line = Number(match[2] ?? match[4] ?? 1);
    const column = Number(match[3] ?? match[5] ?? 1);
    if (!path || !(line > 0 && line < 1e9 && column > 0 && column < 1e9)) continue;
    const offset = raw.indexOf(name);
    result.push({ index: match.index! + offset, label: raw.slice(offset), target: { path, line, column } });
  }
  return result;
}

// xterm uses one-based display cells. UTF-16 offsets differ for wide,
// combining and astral characters, including characters before a link.
export function linkProvider(buffer: IBuffer, cwd: (row: number) => string,
  activate: (e: MouseEvent, target: Target) => void): ILinkProvider {
  return {
    provideLinks(y, callback) {
      let first = y - 1;
      while (first > 0 && first > y - 17 && buffer.getLine(first)?.isWrapped) first--;
      let text = '';
      const cells: { x: number; y: number }[] = [];
      for (let row = first; row < y + 16 && text.length < 16384; row++) {
        const line = buffer.getLine(row);
        if (!line || (row > first && !line.isWrapped)) break;
        for (let x = 0; x < line.length; x++) {
          const cell = line.getCell(x);
          if (!cell || cell.getWidth() === 0) continue;
          const chars = cell.getChars() || ' ';
          text += chars;
          for (let i = 0; i < chars.length; i++) cells.push({ x: x + 1, y: row + 1 });
        }
      }
      callback(targets(text, cwd(y - 1)).map(({ index, label, target }) => ({
        text: label,
        range: { start: cells[index], end: cells[index + label.length - 1] },
        activate: (event: MouseEvent) => activate(event, target),
      })));
    },
  };
}
