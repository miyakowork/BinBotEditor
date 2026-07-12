import { isFormatLanguage } from '../formatters/languages.ts';

export interface SelectionRange {
  from: number;
  to: number;
}

export interface FormatRequestSnapshot {
  requestId: number;
  tabId: string;
  document: string;
}

export interface AiFilenameRequestSnapshot {
  requestId: number;
  tabId: string;
  path: string | null;
}

export function getContextMenuAvailability(
  language: string | undefined,
  selection: SelectionRange,
  isFormatting: boolean,
) {
  const hasSelection = selection.from !== selection.to;
  return {
    format: Boolean(language && isFormatLanguage(language)) && !isFormatting,
    cut: hasSelection,
    copy: hasSelection,
    paste: hasSelection,
  };
}

export function cursorTargetForContextMenu(
  selection: SelectionRange,
  position: number,
): number | null {
  const hasSelection = selection.from !== selection.to;
  if (hasSelection && position >= selection.from && position <= selection.to) {
    return null;
  }
  return position;
}

export function replacementForSelection(selection: SelectionRange, insert: string) {
  return {
    changes: { from: selection.from, to: selection.to, insert },
    selection: { anchor: selection.from + insert.length },
  };
}

export function isFormatResultCurrent(
  start: FormatRequestSnapshot,
  current: FormatRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.tabId === current.tabId
    && start.document === current.document;
}

export function isAiFilenameResultCurrent(
  start: AiFilenameRequestSnapshot,
  current: AiFilenameRequestSnapshot,
): boolean {
  return start.requestId === current.requestId
    && start.tabId === current.tabId
    && start.path === current.path;
}
