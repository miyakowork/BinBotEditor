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
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent bg-input shadow-sm outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-ring/50 data-[checked]:bg-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    >
      <Primitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform data-[checked]:translate-x-4"
      />
    </Primitive.Root>
  );
}
