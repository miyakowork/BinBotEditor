import { Slider as Primitive } from '@base-ui/react/slider';
import { cn } from '@/lib/utils';

type SliderProps = Omit<Primitive.Root.Props<number>, 'className' | 'orientation'> & { className?: string };

export function Slider({ className, 'aria-label': label, 'aria-valuetext': valueText, ...props }: SliderProps) {
  return (
    <Primitive.Root
      data-slot="slider"
      className={cn('relative flex w-full touch-none select-none items-center data-[disabled]:opacity-50', className)}
      {...props}
    >
      <Primitive.Control data-slot="slider-control" className="flex h-6 w-full cursor-pointer items-center data-[disabled]:cursor-not-allowed">
        <Primitive.Track data-slot="slider-track" className="relative h-1.5 w-full overflow-hidden rounded-full bg-input">
          <Primitive.Indicator data-slot="slider-range" className="rounded-full bg-primary" />
        </Primitive.Track>
        <Primitive.Thumb
          data-slot="slider-thumb"
          aria-label={label}
          aria-valuetext={valueText}
          className="block h-3.5 w-3.5 rounded-full border border-primary bg-background shadow-sm outline-none transition-shadow hover:ring-4 hover:ring-ring/20 focus-within:ring-4 focus-within:ring-ring/30"
        />
      </Primitive.Control>
    </Primitive.Root>
  );
}
