import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { forwardRef, useEffect, useState, type ComponentPropsWithoutRef } from 'react';
import { cn } from '@/lib/utils';
import { restoreDialogFocus } from '@/utils/focusCoordinator';

export const Dialog = DialogPrimitive.Root;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

type DialogContentProps = Omit<ComponentPropsWithoutRef<typeof DialogPrimitive.Popup>, 'className'> & {
  className?: string;
};

export const DialogContent = forwardRef<HTMLDivElement, DialogContentProps>(
  function DialogContent({ className, children, ...props }, ref) {
    const [previous] = useState(() => {
      if (typeof document === 'undefined') return null;
      const active = document.activeElement;
      return active instanceof HTMLElement ? active : null;
    });
    const restoreFallback = props.finalFocus === undefined;
    useEffect(() => () => {
      if (restoreFallback) {
        requestAnimationFrame(() => restoreDialogFocus(previous, document));
      }
    }, [previous, restoreFallback]);

    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          data-slot="dialog-overlay"
          className="fixed inset-0 z-50 animate-fade-in bg-[var(--scrim)]"
        />
        <DialogPrimitive.Popup
          ref={ref}
          data-slot="dialog-content"
          aria-modal="true"
          className={cn(
            'fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-3rem)] max-w-[calc(100vw-3rem)] -translate-x-1/2 -translate-y-1/2 animate-dialog-in overflow-auto rounded-xl border border-input bg-popover text-popover-foreground shadow-[var(--floating-shadow)] outline-none',
            className,
          )}
          {...props}
        >
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    );
  },
);
