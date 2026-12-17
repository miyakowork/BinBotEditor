import { Switch as Primitive } from '@base-ui/react/switch';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import FocusSafeButton from './FocusSafeButton';

type SwitchProps = Omit<ComponentProps<typeof Primitive.Root>, 'className'> & { className?: string };

export function Switch({ className, ...props }: SwitchProps) {
  return (
    <Primitive.Root
      data-slot="switch"
      nativeButton
      render={<FocusSafeButton />}
      className={cn(
        'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border border-input bg-transparent outline-none transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)]',
        'focus-visible:ring-2 focus-visible:ring-ring/60 data-[checked]:border-primary data-[checked]:bg-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45',
        className,
      )}
      {...props}
    >
      <Primitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block h-3 w-3 translate-x-0.5 rounded-full bg-muted-foreground transition-transform duration-[140ms] ease-[var(--ease-spring)] data-[checked]:translate-x-[15px] data-[checked]:bg-primary-foreground"
      />
    </Primitive.Root>
  );
}
