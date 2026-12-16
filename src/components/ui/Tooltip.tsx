import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import type { ReactElement, ReactNode } from 'react';

interface TooltipProps {
  content: ReactNode;
  children: ReactElement<{ disabled?: boolean }>;
  side?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}

export default function Tooltip({ content, children, side = 'bottom', delay = 400 }: TooltipProps) {
  return (
    <TooltipPrimitive.Root disableHoverablePopup disabled={children.props.disabled}>
      <TooltipPrimitive.Trigger render={children} delay={delay} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner
          positionMethod="fixed"
          side={side}
          sideOffset={8}
          collisionPadding={8}
          className="pointer-events-none z-[9999]"
        >
          <TooltipPrimitive.Popup
            data-slot="tooltip-content"
            role="tooltip"
            className="max-w-[min(22rem,calc(100vw-16px))] break-words rounded-md bg-foreground px-2.5 py-1 text-xs text-background shadow-md"
          >
            {content}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
