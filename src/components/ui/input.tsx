import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from '@/lib/utils';

export const Input = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<'input'>>(
  function Input({ className, ...props }, ref) {
    return (
      <InputPrimitive
        ref={ref}
        data-slot="input"
        className={cn(
          'h-9 min-w-0 rounded border border-input bg-transparent px-3 text-sm text-foreground outline-none transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)]',
          'placeholder:text-dim hover:border-muted-foreground/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:opacity-50',
          className,
        )}
        {...props}
      />
    );
  },
);
