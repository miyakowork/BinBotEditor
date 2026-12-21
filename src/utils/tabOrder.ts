export type TabDropPlacement = 'before' | 'after';

export function reorderTabItems<T extends { id: string }>(
  items: T[],
  draggedId: string,
  targetId: string,
  placement: TabDropPlacement,
): T[] {
  if (draggedId === targetId) return items;
  if (!items.some((item) => item.id === draggedId)) return items;
  if (!items.some((item) => item.id === targetId)) return items;

  const draggedItem = items.find((item) => item.id === draggedId);
  if (!draggedItem) return items;

  const reordered = items.filter((item) => item.id !== draggedId);
  const targetIndex = reordered.findIndex((item) => item.id === targetId);
  const insertionIndex = targetIndex + (placement === 'after' ? 1 : 0);
  reordered.splice(insertionIndex, 0, draggedItem);

  return reordered.every((item, index) => item === items[index]) ? items : reordered;
}

export function getTabDropPlacement(
  clientX: number,
  targetLeft: number,
  targetWidth: number,
): TabDropPlacement {
  return clientX < targetLeft + targetWidth / 2 ? 'before' : 'after';
}

export function hasExceededTabDragThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  threshold = 5,
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) >= threshold;
}

/** 根据指针 x 与剩余标签的中点，计算实时空隙应插入的索引（0..tabRects.length）。 */
export function getTabGapIndex(
  clientX: number,
  tabRects: readonly { left: number; width: number }[],
): number {
  for (let index = 0; index < tabRects.length; index += 1) {
    const rect = tabRects[index];
    if (clientX < rect.left + rect.width / 2) return index;
  }
  return tabRects.length;
}

/** 把空隙索引换算成 reorderTab 需要的 targetId + placement。 */
export function resolveTabGapDrop(
  remainingIds: readonly string[],
  gapIndex: number,
): { targetId: string; placement: TabDropPlacement } | null {
  if (remainingIds.length === 0) return null;
  if (gapIndex <= 0) return { targetId: remainingIds[0], placement: 'before' };
  if (gapIndex >= remainingIds.length) {
    return { targetId: remainingIds[remainingIds.length - 1], placement: 'after' };
  }
  return { targetId: remainingIds[gapIndex], placement: 'before' };
}

/** 开始拖动时的空隙索引：移除被拖标签后，原位置在剩余列表中的索引。 */
export function getInitialTabGapIndex(
  items: readonly { id: string }[],
  draggedId: string,
): number {
  const index = items.findIndex((item) => item.id === draggedId);
  if (index < 0) return 0;
  return Math.min(index, items.length - 1);
}
