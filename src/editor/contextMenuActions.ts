export interface SelectionRange {
  from: number;
  to: number;
}

export function getContextMenuAvailability(selection: SelectionRange) {
  const hasSelection = selection.from !== selection.to;
  return {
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
