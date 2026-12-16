import { isFocusEligible } from './focusEligibility.ts';

// Base UI manages focus inside overlays. Editor commands still need to target
// the currently mounted CodeMirror view across tab changes.
let editorFallback: (() => void) | null = null;

export function registerEditorFocusFallback(focus: () => void): () => void {
  editorFallback = focus;
  return () => {
    if (editorFallback === focus) editorFallback = null;
  };
}

export function restoreEditorFocus(): void {
  editorFallback?.();
}

// Base UI normally restores focus. A nested vault prompt can temporarily
// disable the filename field and leave focus on the body after it closes.
export function restoreDialogFocus(previous: HTMLElement | null, owner: Document): void {
  if (owner.activeElement !== owner.body) return;
  if (previous !== owner.body && isFocusEligible(previous)) {
    previous.focus({ preventScroll: true });
  } else if (!owner.querySelector('[data-slot="dialog-content"]')) {
    restoreEditorFocus();
  }
}
