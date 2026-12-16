import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Adapted from shadcn/ui base-nova. Tabs and other composite controls own their layout.
const buttonVariants = cva(
  'select-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50 [&_svg]:shrink-0 [&_svg]:pointer-events-none',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        outline: 'border border-input bg-background text-foreground shadow-sm hover:bg-muted',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/75',
        ghost: 'text-muted-foreground hover:bg-secondary hover:text-foreground',
        destructive: 'bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:ring-destructive/30',
        link: 'text-primary underline-offset-4 hover:underline',
        plain: '',
      },
      size: {
        default: 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium',
        sm: 'inline-flex min-h-7 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium',
        icon: 'inline-flex size-7 shrink-0 items-center justify-center rounded-md',
        plain: '',
      },
    },
    defaultVariants: { variant: 'plain', size: 'plain' },
  },
);

export type ButtonProps = ComponentPropsWithoutRef<'button'> & VariantProps<typeof buttonVariants>;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button({ className, variant = 'plain', size, ...props }, ref) {
    return (
      <ButtonPrimitive
        ref={ref}
        data-slot="button"
        data-variant={variant}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
