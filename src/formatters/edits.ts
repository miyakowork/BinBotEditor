import { diffLines } from 'diff';
import type { FormatRange, TextEdit } from './types.ts';

interface DiffHunk extends TextEdit {
  formattedFrom: number;
  formattedTo: number;
}

function validateRange(range: FormatRange, textLength: number): void {
  if (!Number.isFinite(range.from) || !Number.isFinite(range.to)
    || range.from < 0 || range.from > range.to || range.to > textLength) {
    throw new RangeError(`Invalid format range ${range.from}..${range.to}`);
  }
}

function lineStart(text: string, offset: number): number {
  return text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
}

function lineEnd(text: string, offset: number): number {
  const newline = text.indexOf('\n', offset);
  return newline === -1 ? text.length : newline + 1;
}

function lineEndForSpan(text: string, from: number, to: number): number {
  return lineEnd(text, to > from ? to - 1 : to);
}

function minimizeEdit(edit: TextEdit, before: string): TextEdit {
  const removed = before.slice(edit.from, edit.to);
  let prefix = 0;
  while (prefix < removed.length && prefix < edit.insert.length
    && removed[prefix] === edit.insert[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (suffix < removed.length - prefix && suffix < edit.insert.length - prefix
    && removed[removed.length - 1 - suffix] === edit.insert[edit.insert.length - 1 - suffix]) {
    suffix += 1;
  }

  return {
    from: edit.from + prefix,
    to: edit.to - suffix,
    insert: edit.insert.slice(prefix, edit.insert.length - suffix),
  };
}

function collectHunks(before: string, after: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let originalOffset = 0;
  let formattedOffset = 0;
  let current: DiffHunk | undefined;

  const flush = () => {
    if (current) hunks.push(current);
    current = undefined;
  };

  for (const chunk of diffLines(before, after, { newlineIsToken: true })) {
    if (!chunk.added && !chunk.removed) {
      flush();
      originalOffset += chunk.value.length;
      formattedOffset += chunk.value.length;
      continue;
    }

    current ??= {
      from: originalOffset,
      to: originalOffset,
      insert: '',
      formattedFrom: formattedOffset,
      formattedTo: formattedOffset,
    };

    if (chunk.removed) {
      originalOffset += chunk.value.length;
      current.to = originalOffset;
    } else {
      current.insert += chunk.value;
      formattedOffset += chunk.value.length;
      current.formattedTo = formattedOffset;
    }
  }
  flush();

  return hunks;
}

export function buildFormatEdits(
  before: string,
  after: string,
  range?: FormatRange,
): TextEdit[] {
  if (range) validateRange(range, before.length);
  if (before === after) return [];

  const hunks = collectHunks(before, after);
  if (!range) {
    return hunks.map(({ from, to, insert }) => minimizeEdit({ from, to, insert }, before));
  }

  if (range.from === range.to) return [];

  return hunks.flatMap((hunk) => {
    if (hunk.from === hunk.to) {
      if (hunk.from < range.from || hunk.from >= range.to) return [];

      const formattedFrom = lineStart(after, hunk.formattedFrom);
      const formattedTo = lineEndForSpan(after, hunk.formattedFrom, hunk.formattedTo);
      return [{
        from: hunk.from,
        to: hunk.to,
        insert: after.slice(formattedFrom, formattedTo),
      }];
    }

    const from = lineStart(before, hunk.from);
    const to = lineEndForSpan(before, hunk.from, hunk.to);
    if (from >= range.to || to <= range.from) return [];

    if (hunk.formattedFrom === hunk.formattedTo) {
      return [{ from, to, insert: '' }];
    }

    const formattedFrom = lineStart(after, hunk.formattedFrom);
    const formattedTo = lineEndForSpan(after, hunk.formattedFrom, hunk.formattedTo);
    return [{ from, to, insert: after.slice(formattedFrom, formattedTo) }];
  });
}
