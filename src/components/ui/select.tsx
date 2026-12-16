import { Select as Primitive } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

type Styled<Props> = Omit<Props, 'className'> & { className?: string };

export const Select = Primitive.Root;
export const SelectValue = Primitive.Value;

// Searchable and plain selectors share the same footprint in a settings row.
export const choiceStyles = {
  trigger: cn(
    'group/choice inline-flex h-8 min-w-[160px] max-w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-sm outline-none transition-colors',
    'hover:bg-accent focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 data-[popup-open]:border-ring data-[popup-open]:ring-2 data-[popup-open]:ring-ring/30',
    'data-[placeholder]:text-muted-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
  ),
  icon: 'shrink-0 text-muted-foreground transition-transform group-data-[popup-open]/choice:rotate-180',
  popup: 'flex max-h-[min(15rem,var(--available-height))] min-w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-lg border border-input bg-popover text-xs text-popover-foreground shadow-md outline-none',
  list: 'min-h-0 overflow-y-auto overscroll-contain p-1 outline-none empty:p-0',
  item: 'flex cursor-default select-none items-center justify-between gap-3 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[selected]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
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
