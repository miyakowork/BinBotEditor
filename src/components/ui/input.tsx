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
          'h-9 min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors',
          'placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:opacity-60',
          className,
        )}
        {...props}
      />
    );
  },
);
