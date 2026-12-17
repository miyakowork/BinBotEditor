import { ContextMenu } from '@base-ui/react/context-menu';
import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

export const ContextMenuRoot = ContextMenu.Root;

type ContextMenuContentProps = Omit<ContextMenu.Popup.Props, 'className'> & {
  anchor: ContextMenu.Positioner.Props['anchor'];
  onOutsidePress: () => void;
  className?: string;
};

export const ContextMenuContent = forwardRef<HTMLDivElement, ContextMenuContentProps>(
  function ContextMenuContent({ anchor, onOutsidePress, className, ...props }, ref) {
    return (
      <ContextMenu.Portal>
        {/* 菜单由外部右键事件挂载，避免触发长按菜单的 500ms 关闭保护。 */}
        <ContextMenu.Backdrop
          className="fixed inset-0 z-[9998]"
          onPointerDownCapture={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onOutsidePress();
          }}
        />
        <ContextMenu.Positioner
          anchor={anchor}
          side="bottom"
          align="start"
          collisionPadding={8}
          className="z-[9999] isolate"
        >
          <ContextMenu.Popup
            ref={ref}
            data-slot="context-menu-content"
            className={cn(
              'min-w-[min(220px,calc(100vw-16px))] max-w-[calc(100vw-16px)] max-h-[var(--available-height)] overflow-y-auto',
              'select-none rounded-xl border border-input bg-popover p-1.5 text-popover-foreground shadow-[var(--floating-shadow)] outline-none animate-dialog-in',
              className,
            )}
            {...props}
          />
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    );
  },
);

export function ContextMenuSeparator() {
  return <ContextMenu.Separator data-slot="context-menu-separator" className="-mx-1 my-1 h-px bg-border" />;
}
