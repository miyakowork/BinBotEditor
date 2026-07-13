const focusableSelector = [
  'a[href]',
  'button',
  'input',
  'select',
  'textarea',
  '[tabindex]',
].join(',');

function isVisible(element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView;
  return element.getClientRects().length > 0
    && view?.getComputedStyle(element).visibility !== 'hidden';
}

export function getTemporaryFocusCandidates(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(focusableSelector),
  ).filter((element) => (
    element.isConnected
    && element.tabIndex >= 0
    && !element.matches(':disabled')
    && !element.closest('[hidden], [inert], [aria-hidden="true"]')
    && isVisible(element)
  ));
}

export function handleTemporaryFocusKeyDown(
  event: KeyboardEvent,
  container: HTMLElement,
  onEscape: () => void,
  activeElement: Element | null,
): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    onEscape();
    return;
  }
  if (event.key !== 'Tab') return;

  const focusable = getTemporaryFocusCandidates(container);
  if (focusable.length === 0) {
    event.preventDefault();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const movingBeforeFirst = event.shiftKey
    && (activeElement === first || !container.contains(activeElement));
  const movingAfterLast = !event.shiftKey
    && (activeElement === last || !container.contains(activeElement));
  if (!movingBeforeFirst && !movingAfterLast) return;

  event.preventDefault();
  (event.shiftKey ? last : first).focus({ preventScroll: true });
}
