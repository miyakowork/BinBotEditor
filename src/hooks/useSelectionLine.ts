import { useLayoutEffect, useRef } from 'react';
import { MOTION_TOKENS } from '../theme/tokens.ts';

type Bounds = Pick<DOMRect, 'left' | 'width'>;

// The leading edge moves first. Keep both ends within the two controls,
// even when going backwards or switching between very different widths.
export function selectionFrames(from: Bounds, to: Bounds): Keyframe[] {
  if (!from.width || !to.width) return [];
  const dx = from.left - to.left;
  const dr = dx + from.width - to.width;
  if (Math.max(Math.abs(dx), Math.abs(dr)) < 0.5) return [];
  const lead = Math.min(Math.abs(dx) * 0.08, Math.abs(dr) * 0.08, 10);
  const frame = (x: number, width: number) => ({
    transform: `translateX(${x}px) scaleX(${width / to.width})`,
  });
  return [
    frame(dx, from.width),
    frame(dx / 2 - lead, (from.width + to.width) / 2 + 2 * lead),
    frame(0, to.width),
  ];
}

/** Attach to the active marker. Each marker stays anchored to its own control
 * when the window resizes. Passing null suspends the effect during tab drags. */
export function useSelectionLine(selection: string | number | null) {
  const selected = useRef<HTMLSpanElement>(null);
  const previous = useRef<HTMLSpanElement | null>(null);
  const flight = useRef<Animation>();

  useLayoutEffect(() => {
    const from = previous.current;
    const to = selection === null ? null : selected.current;
    previous.current = to;
    // Snapshot the moving edge before cancelling, so fast key repeats retarget it.
    const start = from?.isConnected ? from.getBoundingClientRect() : null;
    flight.current?.cancel();
    if (!start || !to?.animate || from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frames = selectionFrames(start, to.getBoundingClientRect());
    if (frames.length) {
      flight.current = to.animate(frames, {
        duration: parseInt(MOTION_TOKENS['motion-panel'], 10),
        easing: MOTION_TOKENS['ease-out'],
      });
    }
  }, [selection]);

  useLayoutEffect(() => () => flight.current?.cancel(), []);
  return selected;
}
