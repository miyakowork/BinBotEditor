import { Select as Primitive } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

type Styled<Props> = Omit<Props, 'className'> & { className?: string };

export const Select = Primitive.Root;
export const SelectValue = Primitive.Value;

// 输入类控件：透明底 + 1px 描边 + 圆角 4；焦点环 2px 焦点蓝。
export const choiceStyles = {
  trigger: cn(
    'group/choice inline-flex h-8 min-w-[160px] max-w-full items-center justify-between gap-2 rounded border border-input bg-transparent px-2.5 text-xs text-foreground outline-none transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)]',
    'hover:border-muted-foreground/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 data-[popup-open]:border-ring',
    'data-[placeholder]:text-dim data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
  ),
  icon: 'shrink-0 text-muted-foreground transition-transform duration-150 group-data-[popup-open]/choice:rotate-180',
  popup: 'flex max-h-[min(15rem,var(--available-height))] min-w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-xl border border-input bg-popover text-xs text-popover-foreground shadow-[var(--floating-shadow)] outline-none',
  list: 'min-h-0 overflow-y-auto overscroll-contain p-1 outline-none empty:p-0',
  item: 'flex cursor-default select-none items-center justify-between gap-3 rounded px-2 py-1.5 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[selected]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
  check: 'shrink-0 text-primary',
};

export function SelectTrigger({ children, className, ...props }: Styled<ComponentProps<typeof Primitive.Trigger>>) {
  return (
    <Primitive.Trigger
      data-slot="select-trigger"
      className={cn(choiceStyles.trigger, className)}
      onKeyDown={(event) => {
        // Escape can arrive before the popup has taken focus.
        if (event.key === 'Escape' && event.currentTarget.hasAttribute('data-popup-open')) event.stopPropagation();
      }}
      {...props}
    >
      <span className="truncate">{children}</span>
      <Primitive.Icon className={choiceStyles.icon}><ChevronDown size={14} /></Primitive.Icon>
    </Primitive.Trigger>
  );
}

export function SelectContent({ children, className, ...props }: Styled<ComponentProps<typeof Primitive.Popup>>) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner className="z-[9999]" sideOffset={5} align="start" alignItemWithTrigger={false}>
        <Primitive.Popup
          data-slot="select-content"
          className={cn(choiceStyles.popup, className)}
          onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}
          {...props}
        >
          <Primitive.List className={choiceStyles.list}>{children}</Primitive.List>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export function SelectItem({ children, className, ...props }: Styled<ComponentProps<typeof Primitive.Item>>) {
  return (
    <Primitive.Item data-slot="select-item" className={cn(choiceStyles.item, className)} {...props}>
      <Primitive.ItemText className="truncate">{children}</Primitive.ItemText>
      <Primitive.ItemIndicator className={choiceStyles.check}><Check size={15} /></Primitive.ItemIndicator>
    </Primitive.Item>
  );
}
