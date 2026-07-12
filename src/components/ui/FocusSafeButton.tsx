import { forwardRef } from 'react';
import type {
  ButtonHTMLAttributes,
  MouseEvent,
  PointerEvent,
} from 'react';

type FocusSafeButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

const FocusSafeButton = forwardRef<HTMLButtonElement, FocusSafeButtonProps>(
  function FocusSafeButton(
    {
      disabled,
      onClick,
      onPointerDown,
      type = 'button',
      ...props
    },
    ref,
  ) {
    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(event);
      if (event.button !== 0 || disabled || event.defaultPrevented) return;

      event.preventDefault();
      onClick?.(event);
    };

    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
      if (event.detail === 0) {
        onClick?.(event);
        return;
      }

      event.preventDefault();
      event.stopPropagation();
    };

    return (
      <button
        {...props}
        ref={ref}
        type={type}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
      />
    );
  },
);

export default FocusSafeButton;
