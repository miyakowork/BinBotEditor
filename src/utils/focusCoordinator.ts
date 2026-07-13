import { isFocusEligible } from './focusEligibility.ts';

export type FocusTarget = HTMLElement;

interface FocusLayer {
  token: symbol;
  target: FocusTarget | null;
}

const layers: FocusLayer[] = [];
let editorFallback: (() => void) | null = null;
let scheduledFrame: number | null = null;

export function captureFocusTarget(
  active: Element | null = typeof document === 'undefined' ? null : document.activeElement,
): FocusTarget | null {
  return typeof HTMLElement !== 'undefined' && active instanceof HTMLElement && isFocusEligible(active)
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
  const index = layers.findIndex((layer) => layer.token === token);
  if (index < 0) return false;
  if (index !== layers.length - 1) {
    layers.splice(index, 1);
    return false;
  }
  const layer = layers[index];
  layers.pop();
  if (isFocusEligible(layer.target)) layer.target.focus({ preventScroll: true });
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
