import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MOTION_TOKENS } from '../../theme/tokens';

interface RevealProps {
  open: boolean;
  children: ReactNode;
  keepMounted?: boolean;
  sidebar?: boolean;
}

/** Deactivate immediately, retaining the last visible content only for the
 * fade-out. Reopening cancels the pending teardown, even on rapid key repeats. */
export default function Reveal({ open, children, keepMounted, sidebar }: RevealProps) {
  const region = useRef<HTMLDivElement>(null);
  const content = useRef<ReactNode>(null);
  const [present, setPresent] = useState(open);
  const closing = !open && present;

  useLayoutEffect(() => {
    if (open) content.current = children;
    else if (!closing) content.current = null;
  }, [open, closing, children]);

  useLayoutEffect(() => {
    if (region.current) region.current.inert = !open;
    if (open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPresent(open);
    } else if (closing) {
      const timer = window.setTimeout(() => setPresent(false), parseInt(MOTION_TOKENS['motion-base'], 10));
      return () => window.clearTimeout(timer);
    }
  }, [open, closing]);

  if (!open && !present && !keepMounted) return null;
  return (
    <div
      ref={region}
      data-state={open ? 'open' : 'closed'}
      aria-hidden={!open}
      className={`reveal ${sidebar ? 'reveal-sidebar' : 'reveal-row'} ${!open && !present ? 'hidden' : ''}`}
    >
      {closing ? content.current : children}
    </div>
  );
}
