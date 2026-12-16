import { Combobox as Primitive } from '@base-ui/react/combobox';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { choiceStyles } from './select';

type Styled<Props> = Omit<Props, 'className'> & { className?: string };

export const Combobox = Primitive.Root;
export const ComboboxValue = Primitive.Value;
export const ComboboxEmpty = Primitive.Empty;

export function ComboboxTrigger({ className, children, ...props }: Styled<ComponentProps<typeof Primitive.Trigger>>) {
  return (
    <Primitive.Trigger
      data-slot="combobox-trigger"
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

export function ComboboxContent({ className, ...props }: Styled<ComponentProps<typeof Primitive.Popup>>) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner className="z-[9999]" sideOffset={5} align="start">
        <Primitive.Popup
          data-slot="combobox-content"
          className={cn(choiceStyles.popup, className)}
          onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export function ComboboxInput({ className, ...props }: Styled<ComponentProps<typeof Primitive.Input>>) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 border-b border-input px-2.5">
      <Search size={14} className="shrink-0 text-muted-foreground" aria-hidden />
      <Primitive.Input
        data-slot="combobox-input"
        className={cn('min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground', className)}
        spellCheck={false}
        onKeyDown={(event) => {
          // Keep candidate navigation and confirmation with the IME, including Safari's final Enter.
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
            event.preventBaseUIHandler();
            event.stopPropagation();
          }
        }}
        {...props}
      />
    </div>
  );
}

export function ComboboxList({ className, ...props }: Styled<ComponentProps<typeof Primitive.List>>) {
  return <Primitive.List data-slot="combobox-list" className={cn(choiceStyles.list, className)} {...props} />;
}

export function ComboboxItem({ className, children, ...props }: Styled<ComponentProps<typeof Primitive.Item>>) {
  return (
    <Primitive.Item data-slot="combobox-item" className={cn(choiceStyles.item, className)} {...props}>
      <span className="truncate">{children}</span>
      <Primitive.ItemIndicator className={choiceStyles.check}><Check size={15} /></Primitive.ItemIndicator>
    </Primitive.Item>
  );
}
