import FocusSafeButton from './FocusSafeButton';
import type { FocusSafeButtonProps } from './FocusSafeButton';

export function FocusSafeNavigationItem(props: FocusSafeButtonProps) {
  return <FocusSafeButton data-focus-navigation-owner restoreFocus="none" {...props} />;
}

export default FocusSafeNavigationItem;
