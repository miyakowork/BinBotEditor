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
