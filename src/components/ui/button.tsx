import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// A′ 石墨绿：主按钮 = 信号绿，圆角 4，按压 80ms 下沉 1px。
const buttonVariants = cva(
  'press-key select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-45 [&_svg]:shrink-0 [&_svg]:pointer-events-none',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 font-semibold',
        outline: 'border border-input bg-transparent text-foreground hover:bg-muted',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground',
        destructive: 'border border-destructive/50 bg-transparent text-destructive hover:bg-destructive/10 focus-visible:ring-destructive/40',
        link: 'text-[rgb(var(--syn-typ))] underline-offset-4 hover:underline',
        plain: '',
      },
      size: {
        default: 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium',
        sm: 'inline-flex min-h-7 items-center justify-center gap-1 rounded px-2 text-xs font-medium',
        icon: 'inline-flex size-7 shrink-0 items-center justify-center rounded',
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
