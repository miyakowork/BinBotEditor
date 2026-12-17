import { Radio } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const RadioGroup = RadioGroupPrimitive;

export function RadioGroupItem({ className, ...props }: Omit<ComponentProps<typeof Radio.Root>, 'className'> & { className?: string }) {
  return (
    <Radio.Root
      data-slot="radio-group-item"
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded px-2.5 py-1 text-xs text-muted-foreground outline-none transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)]',
        'hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-[checked]:font-medium data-[checked]:text-foreground',
        className,
      )}
      {...props}
    />
  );
}
