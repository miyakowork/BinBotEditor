import { ContextMenu } from '@base-ui/react/context-menu';
import { cn } from '@/lib/utils';
import FocusSafeButton from './FocusSafeButton';

type FocusSafeMenuItemProps = Omit<ContextMenu.Item.Props, 'className' | 'render' | 'nativeButton'> & {
  className?: string;
  variant?: 'default' | 'destructive';
};

export function FocusSafeMenuItem({ className, variant = 'default', ...props }: FocusSafeMenuItemProps) {
  return (
    <ContextMenu.Item
      nativeButton
      render={<FocusSafeButton restoreFocus="none" />}
      data-slot="context-menu-item"
      data-variant={variant}
      className={cn(
        'flex w-full cursor-default items-center gap-6 rounded px-2 py-1.5 text-left text-[13px] outline-none',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
        variant === 'destructive'
          ? 'text-destructive data-[highlighted]:bg-destructive/10'
          : 'data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground',
        className,
      )}
      {...props}
    />
  );
}

export default FocusSafeMenuItem;
