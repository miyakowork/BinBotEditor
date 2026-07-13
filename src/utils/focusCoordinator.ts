export type FocusTarget = HTMLElement;

interface FocusLayer {
  token: symbol;
  target: FocusTarget | null;
}

const layers: FocusLayer[] = [];
let editorFallback: (() => void) | null = null;
let scheduledFrame: number | null = null;

function canRestore(target: FocusTarget | null): target is FocusTarget {
  return Boolean(target?.isConnected && target.matches(':not([disabled]):not([aria-hidden="true"])'));
}

export function captureFocusTarget(
  active: Element | null = typeof document === 'undefined' ? null : document.activeElement,
): FocusTarget | null {
  return typeof HTMLElement !== 'undefined' && active instanceof HTMLElement && canRestore(active)
    ? active
    : null;
}

export function registerEditorFocusFallback(focus: () => void): () => void {
  editorFallback = focus;
  return () => {
    if (editorFallback === focus) editorFallback = null;
  };
}

export function restoreEditorFocus(): void {
  editorFallback?.();
}

export function pushFocusLayer(target = captureFocusTarget()): symbol {
  const token = Symbol('focus-layer');
  layers.push({ token, target });
  return token;
}

export function restoreFocusLayer(token: symbol): boolean {
  const layer = layers[layers.length - 1];
  if (!layer || layer.token !== token) return false;
  layers.pop();
  if (canRestore(layer.target)) layer.target.focus({ preventScroll: true });
  else editorFallback?.();
  return true;
}

export function scheduleFocus(action: () => void): () => void {
  if (scheduledFrame !== null) cancelAnimationFrame(scheduledFrame);
  const frame = requestAnimationFrame(() => {
    if (scheduledFrame === frame) scheduledFrame = null;
    action();
  });
  scheduledFrame = frame;
  return () => {
    if (scheduledFrame !== frame) return;
    cancelAnimationFrame(frame);
    scheduledFrame = null;
  };
}
