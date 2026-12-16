import { forwardRef } from 'react';
import type {
  MouseEvent,
  PointerEvent,
} from 'react';
import { Button, type ButtonProps } from './button';
import { restoreEditorFocus } from '../../utils/focusCoordinator';
import { preservesNativeSubmitClick, submitOnPrimaryPointer } from '../../utils/focusSafeSubmit';

export interface FocusSafeButtonProps extends ButtonProps {
  restoreFocus?: 'editor' | 'none';
  activationMode?: 'pointerdown' | 'pointerup';
}

const FocusSafeButton = forwardRef<HTMLButtonElement, FocusSafeButtonProps>(
  function FocusSafeButton(
    {
      disabled,
      onClick,
      onPointerDown,
      onPointerUp,
      activationMode = 'pointerdown',
      restoreFocus = 'none',
      type = 'button',
      ...props
    },
    ref,
  ) {
    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(event);
      if (event.button !== 0 || disabled || event.defaultPrevented) return;
      if (activationMode === 'pointerup') return;

      if (type === 'submit' && !onClick) {
        submitOnPrimaryPointer(event);
        return;
      }
      event.preventDefault();
      onClick?.(event);
      if (restoreFocus === 'editor') restoreEditorFocus();
    };

    const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerUp?.(event);
      if (activationMode !== 'pointerup' || event.button !== 0 || disabled || event.defaultPrevented) return;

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
      <Button
        {...props}
        ref={ref}
        type={type}
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onClick={handleClick}
      />
    );
  },
);

export default FocusSafeButton;
