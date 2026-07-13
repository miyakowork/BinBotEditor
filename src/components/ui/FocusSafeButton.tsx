import { forwardRef } from 'react';
import type {
  ButtonHTMLAttributes,
  MouseEvent,
  PointerEvent,
} from 'react';
import { restoreEditorFocus } from '../../utils/focusCoordinator';
import { preservesNativeSubmitClick, submitOnPrimaryPointer } from '../../utils/focusSafeSubmit';

export interface FocusSafeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  restoreFocus?: 'editor' | 'none';
}

const FocusSafeButton = forwardRef<HTMLButtonElement, FocusSafeButtonProps>(
  function FocusSafeButton(
    {
      disabled,
      onClick,
      onPointerDown,
      restoreFocus = 'none',
      type = 'button',
      ...props
    },
    ref,
  ) {
    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(event);
      if (event.button !== 0 || disabled || event.defaultPrevented) return;

      if (type === 'submit' && !onClick) {
        submitOnPrimaryPointer(event);
        return;
      }
      event.preventDefault();
      onClick?.(event);
      if (restoreFocus === 'editor') restoreEditorFocus();
    };

    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
      if (type === 'submit' && !onClick && preservesNativeSubmitClick(event.detail)) return;
      if (event.detail === 0) {
        onClick?.(event);
        if (restoreFocus === 'editor') restoreEditorFocus();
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
