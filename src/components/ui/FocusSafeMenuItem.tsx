import FocusSafeButton from './FocusSafeButton';
import type { FocusSafeButtonProps } from './FocusSafeButton';

export function FocusSafeMenuItem(props: FocusSafeButtonProps) {
  return <FocusSafeButton role="menuitem" restoreFocus="none" {...props} />;
}

export default FocusSafeMenuItem;
