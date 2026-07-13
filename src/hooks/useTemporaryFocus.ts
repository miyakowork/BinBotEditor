import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import {
  pushFocusLayer,
  restoreFocusLayer,
  scheduleFocus,
} from '../utils/focusCoordinator';
import { handleTemporaryFocusKeyDown } from '../utils/temporaryFocusKeydown';

interface UseTemporaryFocusOptions {
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef: RefObject<HTMLElement | null>;
  onEscape: () => void;
  active: boolean;
}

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
      if (!container) return;
      handleTemporaryFocusKeyDown(
        event,
        container,
        () => onEscapeRef.current(),
        document.activeElement,
      );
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
