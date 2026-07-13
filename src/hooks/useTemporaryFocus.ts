import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import {
  pushFocusLayer,
  restoreFocusLayer,
  scheduleFocus,
} from '../utils/focusCoordinator';

interface UseTemporaryFocusOptions {
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef: RefObject<HTMLElement | null>;
  onEscape: () => void;
  active: boolean;
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function useTemporaryFocus({
  containerRef,
  initialFocusRef,
  onEscape,
  active,
}: UseTemporaryFocusOptions): void {
  const layerTokenRef = useRef<symbol | null>(null);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active) return;

    const container = containerRef.current;
    const token = pushFocusLayer();
    layerTokenRef.current = token;
    const cancelScheduledFocus = scheduleFocus(() => {
      initialFocusRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !container) return;

      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      const movingBeforeFirst = event.shiftKey
        && (current === first || !container.contains(current));
      const movingAfterLast = !event.shiftKey
        && (current === last || !container.contains(current));
      if (!movingBeforeFirst && !movingAfterLast) return;

      event.preventDefault();
      (event.shiftKey ? last : first).focus({ preventScroll: true });
    };

    container?.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelScheduledFocus();
      container?.removeEventListener('keydown', handleKeyDown);
      if (layerTokenRef.current === token) {
        restoreFocusLayer(token);
        layerTokenRef.current = null;
      }
    };
  }, [active, containerRef, initialFocusRef]);
}
