import type { HTMLAttributes, PointerEvent } from 'react';

export interface FocusSafeBackdropProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onPointerDown'> {
  onDismiss: () => void;
}

function FocusSafeBackdrop({
  onDismiss,
  ...props
}: FocusSafeBackdropProps) {
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.target !== event.currentTarget) return;
    onDismiss();
  };

  return (
    <>
      {/* focus-policy: modal-backdrop-dismiss - only a primary press on the backdrop itself dismisses */}
      <div
        {...props}
        data-focus-policy-exception="modal-backdrop-dismiss"
        onPointerDown={handlePointerDown}
      />
    </>
  );
}

export default FocusSafeBackdrop;
